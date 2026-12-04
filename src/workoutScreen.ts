import { bodyMap } from "./bodymap";
import { button, el, videoToggle } from "./dom";
import { EXERCISES, type ExerciseId } from "./exercises";
import { amountText } from "./plan";
import { MAX_REPS_PER_SET, addSet, beatItText, cheerText, clampReps, type ExerciseReps } from "./reps";
import { createAudioContext, signalTimeUp } from "./sound";
import {
  clockText,
  nextExerciseId,
  workoutOutline,
  type ExerciseStep,
  type RestStep,
  type WorkoutStep,
} from "./workout";

export type WorkoutOptions = {
  muted: boolean;
  onMutedChange: (muted: boolean) => void;
  /** The user left part-way through; nothing should be logged. */
  onQuit: () => void;
  /** The user stepped away to the plan page; the workout is paused until resume() is called. */
  onPause: () => void;
  /**
   * The last step is done; `reps` is what the user really did in each counted set, and `cheer`
   * any cheer earned on the very last set, which has no next screen to show it on.
   */
  onFinish: (reps: ExerciseReps[], cheer: string | null) => void;
  /** Each exercise's reps from the last workout that had it, to beat today. */
  lastTime?: Map<ExerciseId, ExerciseReps>;
};

const TICK_MS = 200;

/** Guides the user through a workout one set at a time, with countdowns for timed sets and rests. */
export class WorkoutSession {
  readonly root: HTMLDivElement = el("div", "workout");
  private readonly steps: WorkoutStep[];
  private readonly totalExercises: number;
  private readonly options: WorkoutOptions;
  private readonly audio: AudioContext | null;
  private index = 0;
  private muted: boolean;
  private timerId: number | undefined;
  private wakeLock: WakeLockSentinel | null = null;
  private ended = false;
  private reps: ExerciseReps[] = [];
  /** A cheer for beating last time, shown at the top of the next screen. */
  private cheer: string | null = null;
  /** Whether the whole-workout list is open; it stays open from step to step until closed. */
  private outlineOpen = false;
  /** The countdown on screen, if any, so a pause can stop it and a resume can pick it up. */
  private countdown: { endsAt: number; display: HTMLElement; onDone: () => void } | null = null;
  /** The countdown frozen by "Back to plan", or null if nothing was counting when the user left. */
  private paused: { secondsLeft: number; display: HTMLElement; onDone: () => void } | null = null;

  /** Call from a tap handler: phones only allow sound that a tap started. */
  constructor(steps: WorkoutStep[], totalExercises: number, options: WorkoutOptions) {
    this.steps = steps;
    this.totalExercises = totalExercises;
    this.options = options;
    this.muted = options.muted;
    this.audio = createAudioContext();
    void this.keepScreenOn();
    this.showStep();
  }

  private showStep(): void {
    this.stopTimer();
    const step = this.steps[this.index];
    this.root.replaceChildren(this.topBar(step));
    if (this.cheer) {
      const cheer = el("p", "workout-cheer", this.cheer);
      cheer.setAttribute("role", "status");
      this.root.append(cheer);
      this.cheer = null;
    }
    this.root.append(step.kind === "rest" ? this.restView(step) : this.exerciseView(step));
  }

  private topBar(step: WorkoutStep): HTMLDivElement {
    const exerciseNumber = step.kind === "rest" ? step.next.exerciseNumber : step.exerciseNumber;
    const bar = el("div", "workout-bar");
    bar.append(el("span", "workout-progress", `Exercise ${exerciseNumber} of ${this.totalExercises}`));

    const controls = el("div", "workout-controls");
    const muteButton = button("btn secondary small", this.muteLabel(), () => {
      this.muted = !this.muted;
      muteButton.textContent = this.muteLabel();
      muteButton.setAttribute("aria-pressed", String(this.muted));
      this.options.onMutedChange(this.muted);
    });
    muteButton.setAttribute("aria-pressed", String(this.muted));
    controls.append(
      muteButton,
      button("btn secondary small", "Back to plan", () => this.pause()),
      button("btn secondary small", "Quit", () => this.quit()),
    );
    bar.append(controls);
    return bar;
  }

  private muteLabel(): string {
    return this.muted ? "Beep off" : "Beep on";
  }

  private exerciseView(step: ExerciseStep): HTMLDivElement {
    const exercise = EXERCISES[step.exerciseId];
    const view = el("div", "workout-body");
    view.append(
      el("p", "workout-kicker", step.totalSets > 1 ? `Set ${step.set} of ${step.totalSets}` : "One round"),
      el("h2", "display workout-name", exercise.name),
      this.upNext(),
    );

    const isLastStep = this.index === this.steps.length - 1;
    const doneLabel = isLastStep ? "Finish workout" : "Done — next";
    let primary: HTMLButtonElement;
    if (step.measure === "reps") {
      // Warm-ups and stretches are all timed, so every rep exercise here is one the user is tested on.
      const lastTime = this.options.lastTime?.get(step.exerciseId);
      const beatIt = beatItText(lastTime, step.set);
      if (beatIt) view.append(el("p", "workout-beat", beatIt));
      const counter = this.repCounter(step.amount);
      view.append(counter.root, el("p", "workout-cue", exercise.cue), bodyMap(exercise.muscles));
      primary = button("btn workout-primary", doneLabel, () => {
        this.reps = addSet(this.reps, step.exerciseId, step.amount, counter.value());
        this.cheer = cheerText(lastTime, step.set, step.amount, counter.value());
        this.advance();
      });
    } else {
      const display = el("div", "display workout-big", clockText(step.amount));
      view.append(display, el("p", "workout-cue", exercise.cue), bodyMap(exercise.muscles));
      let running = false;
      primary = button("btn workout-primary", "Start timer", () => {
        if (running) {
          this.advance();
          return;
        }
        running = true;
        primary.textContent = "Done early — next";
        this.startCountdown(step.amount, display, () => this.advance());
      });
    }

    const video = videoToggle(exercise.video);
    view.append(primary, video.toggle, video.slot);
    return view;
  }

  /**
   * A quiet "Next exercise" line with a link that opens the whole workout, done exercises
   * ticked and the current one marked. Opening it never touches the timer.
   */
  private upNext(): HTMLDivElement {
    const root = el("div", "upnext");
    const nextId = nextExerciseId(this.steps, this.index);
    const line = el("p", "upnext-line", nextId ? `Next exercise: ${EXERCISES[nextId].name}` : "Last exercise");

    const list = el("ol", "upnext-list");
    list.id = "workout-outline";
    for (const item of workoutOutline(this.steps, this.index)) {
      const row = el("li", `upnext-item ${item.status}`);
      const each = amountText(item.measure, item.amount);
      const marker = item.status === "done" ? "✓ " : item.status === "current" ? "▶ " : "";
      row.append(
        el("span", "upnext-item-name", marker + EXERCISES[item.exerciseId].name),
        el("span", "upnext-item-amount", item.sets > 1 ? `${item.sets} × ${each}` : each),
      );
      if (item.status === "current") row.setAttribute("aria-current", "step");
      list.append(row);
    }

    const toggle = button("skip-link upnext-toggle", "", () => {
      this.outlineOpen = !this.outlineOpen;
      show();
    });
    toggle.setAttribute("aria-controls", list.id);
    const show = (): void => {
      list.hidden = !this.outlineOpen;
      toggle.textContent = this.outlineOpen ? "Hide the list" : "See the whole workout";
      toggle.setAttribute("aria-expanded", String(this.outlineOpen));
    };
    show();

    root.append(line, toggle, list);
    return root;
  }

  /**
   * The target in big numbers with − and + beside it, for the reps really done. Starts at the
   * target, so a set that hits it needs no extra taps.
   */
  private repCounter(target: number): { root: HTMLDivElement; value: () => number } {
    let count = target;
    const root = el("div", "repcounter");
    const number = el("div", "display workout-big repcounter-number");
    const note = el("p", "repcounter-note");
    note.setAttribute("aria-live", "polite");

    const show = (): void => {
      number.textContent = amountText("reps", count);
      if (count === target) note.textContent = "Did a different number? Change it before tapping Done.";
      else if (count < target) note.textContent = `${count} of ${target} — ${target - count} short`;
      else note.textContent = `${count} of ${target} — ${count - target} extra!`;
      minus.disabled = count <= 0;
      plus.disabled = count >= MAX_REPS_PER_SET;
    };
    const change = (by: number) => (): void => {
      count = clampReps(count + by);
      show();
    };
    const minus = button("repcounter-step", "−", change(-1));
    minus.setAttribute("aria-label", "One fewer rep");
    const plus = button("repcounter-step", "+", change(1));
    plus.setAttribute("aria-label", "One more rep");

    const row = el("div", "repcounter-row");
    row.append(minus, number, plus);
    root.append(row, note);
    show();
    return { root, value: () => count };
  }

  private restView(step: RestStep): HTMLDivElement {
    const next = step.next;
    const view = el("div", "workout-body");
    const display = el("div", "display workout-big", clockText(step.seconds));
    view.append(
      el("p", "workout-kicker", "Rest"),
      el("h2", "display workout-name", "Catch your breath"),
      this.upNext(),
      display,
      el("p", "workout-cue", `Next: ${EXERCISES[next.exerciseId].name} — set ${next.set} of ${next.totalSets}`),
      button("btn workout-primary", "Skip rest", () => this.advance()),
    );
    this.startCountdown(step.seconds, display, () => this.advance());
    return view;
  }

  /** Counts down against a fixed end time, so the timer stays right even if the phone slows it down. */
  private startCountdown(seconds: number, display: HTMLElement, onDone: () => void): void {
    this.stopTimer();
    const endsAt = Date.now() + seconds * 1000;
    this.countdown = { endsAt, display, onDone };
    this.timerId = window.setInterval(() => {
      const secondsLeft = (endsAt - Date.now()) / 1000;
      display.textContent = clockText(secondsLeft);
      if (secondsLeft <= 0) {
        this.stopTimer();
        this.signalTimeUp();
        onDone();
      }
    }, TICK_MS);
  }

  private stopTimer(): void {
    window.clearInterval(this.timerId);
    this.timerId = undefined;
    this.countdown = null;
  }

  /** Freezes any countdown where it is and hands the screen back to the plan page. */
  private pause(): void {
    const countdown = this.countdown;
    this.paused = countdown
      ? {
          secondsLeft: Math.max(0, (countdown.endsAt - Date.now()) / 1000),
          display: countdown.display,
          onDone: countdown.onDone,
        }
      : null;
    this.stopTimer();
    this.options.onPause();
  }

  /** Comes back to the same set; a paused countdown carries on from the seconds it had left. */
  resume(): void {
    if (this.paused) this.startCountdown(this.paused.secondsLeft, this.paused.display, this.paused.onDone);
    this.paused = null;
  }

  /** Throws a paused workout away without asking, as when the user opens a different plan. */
  discard(): void {
    this.end();
  }

  private signalTimeUp(): void {
    signalTimeUp(this.audio, this.muted);
  }

  private advance(): void {
    this.index++;
    if (this.index >= this.steps.length) {
      this.end();
      this.options.onFinish(this.reps, this.cheer);
    } else {
      this.showStep();
    }
  }

  /**
   * Asks inside the page rather than with window.confirm, which many phone browsers block
   * by answering "no" without showing anything.
   */
  private quit(): void {
    if (this.root.querySelector(".workout-confirm")) return;
    const prompt = el("div", "workout-confirm");
    prompt.setAttribute("role", "alertdialog");
    prompt.setAttribute("aria-label", "Quit this workout?");
    const actions = el("div", "actionrow");
    const quitButton = button("btn small", "Quit workout", () => {
      this.end();
      this.options.onQuit();
    });
    actions.append(
      button("btn secondary small", "Keep going", () => prompt.remove()),
      quitButton,
    );
    prompt.append(el("p", undefined, "Quit this workout? Nothing will be logged."), actions);
    this.root.firstElementChild?.after(prompt);
    quitButton.focus();
  }

  private end(): void {
    this.ended = true;
    this.stopTimer();
    void this.wakeLock?.release();
    void this.audio?.close();
  }

  /** Asks the phone not to dim and lock the screen mid-workout. Not every browser supports this. */
  private async keepScreenOn(): Promise<void> {
    if (!("wakeLock" in navigator)) return;
    try {
      const lock = await navigator.wakeLock.request("screen");
      if (this.ended) void lock.release();
      else this.wakeLock = lock;
    } catch {
      // The browser refused (for example, battery saver is on); the workout still works.
    }
  }
}
