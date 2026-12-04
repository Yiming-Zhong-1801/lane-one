// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ExerciseId } from "./exercises";
import { dayExercises } from "./plan";
import type { ExerciseReps } from "./reps";
import { buildWorkoutSteps, type ExerciseStep } from "./workout";
import { WorkoutSession } from "./workoutScreen";

function startWorkout(lastTime?: Map<ExerciseId, ExerciseReps>) {
  const onQuit = vi.fn();
  const onPause = vi.fn();
  const onFinish = vi.fn<(reps: ExerciseReps[], cheer: string | null) => void>();
  const exerciseIds = dayExercises("full-a");
  const steps = buildWorkoutSteps(exerciseIds, 3);
  const session = new WorkoutSession(steps, exerciseIds.length, {
    muted: true,
    onMutedChange: () => {},
    onQuit,
    onPause,
    onFinish,
    lastTime,
  });
  document.body.replaceChildren(session.root);
  return { session, onQuit, onPause, onFinish, steps };
}

function buttonLabelled(label: string): HTMLButtonElement | undefined {
  return Array.from(document.querySelectorAll("button")).find(
    (node) => node.textContent === label || node.getAttribute("aria-label") === label,
  );
}

function tap(label: string): void {
  const target = buttonLabelled(label);
  if (!target) throw new Error(`No "${label}" button on screen`);
  target.click();
}

/** Moves past the current step: skips rests, ends timed sets early, and finishes rep sets as shown. */
function finishStep(): void {
  if (buttonLabelled("Skip rest")) return tap("Skip rest");
  if (buttonLabelled("Start timer")) {
    tap("Start timer");
    return tap("Done early — next");
  }
  tap(buttonLabelled("Finish workout") ? "Finish workout" : "Done — next");
}

describe("recording the reps really done", () => {
  it("records a short set, and every other set at its target", () => {
    const { onFinish, steps } = startWorkout();
    const repSets = steps.filter((step): step is ExerciseStep => step.kind === "exercise" && step.measure === "reps");
    const first = repSets[0];

    let fellShort = false;
    while (!onFinish.mock.calls.length) {
      if (!fellShort && buttonLabelled("One fewer rep")) {
        tap("One fewer rep");
        tap("One fewer rep");
        tap("One fewer rep");
        expect(document.body.textContent).toContain(`${first.amount - 3} of ${first.amount} — 3 short`);
        fellShort = true;
      }
      finishStep();
    }

    const reps = onFinish.mock.calls[0][0];
    const firstEntry = reps.find((entry) => entry.exerciseId === first.exerciseId);
    expect(firstEntry?.target).toBe(first.amount);
    expect(firstEntry?.done[0]).toBe(first.amount - 3);
    expect(firstEntry?.done.slice(1).every((done) => done === first.amount)).toBe(true);
    expect(firstEntry?.done).toHaveLength(first.totalSets);
    // One entry per rep exercise, none for timed ones like the warm-up.
    expect(reps.map((entry) => entry.exerciseId)).toEqual([...new Set(repSets.map((step) => step.exerciseId))]);
  });

  it("counts extra reps beyond the target", () => {
    const { onFinish } = startWorkout();
    while (!buttonLabelled("One more rep")) finishStep();
    tap("One more rep");
    tap("One more rep");
    expect(document.body.textContent).toContain("2 extra!");
    while (!onFinish.mock.calls.length) finishStep();

    const [firstEntry] = onFinish.mock.calls[0][0];
    expect(firstEntry.done[0]).toBe(firstEntry.target + 2);
  });

  it("can't go below zero", () => {
    startWorkout();
    while (!buttonLabelled("One fewer rep")) finishStep();
    for (let tapCount = 0; tapCount < 50; tapCount++) buttonLabelled("One fewer rep")?.click();
    expect(buttonLabelled("One fewer rep")?.disabled).toBe(true);
    expect(document.querySelector(".repcounter-number")?.textContent).toBe("0 reps");
  });
});

describe("beating last time in workout mode", () => {
  /** The first rep exercise of the workout, and a "last time" where its first set fell 3 short. */
  function shortLastTime() {
    const steps = buildWorkoutSteps(dayExercises("full-a"), 3);
    const first = steps.find((step): step is ExerciseStep => step.kind === "exercise" && step.measure === "reps");
    if (!first) throw new Error("full-a should have a rep exercise");
    const lastTime = new Map<ExerciseId, ExerciseReps>([
      [first.exerciseId, { exerciseId: first.exerciseId, target: first.amount, done: [first.amount - 3] }],
    ]);
    return { first, lastTime };
  }

  it("asks to beat last time's number, then cheers when the target is hit", () => {
    const { first, lastTime } = shortLastTime();
    startWorkout(lastTime);
    while (!buttonLabelled("One fewer rep")) finishStep();

    expect(document.body.textContent).toContain(`Last time: ${first.amount - 3} of ${first.amount}. Beat it today.`);
    finishStep();
    expect(document.querySelector(".workout-cheer")?.textContent).toBe(
      `${first.amount}! Target hit, up from ${first.amount - 3} last time.`,
    );
  });

  it("doesn't cheer a set that only matched last time", () => {
    const { lastTime } = shortLastTime();
    startWorkout(lastTime);
    while (!buttonLabelled("One fewer rep")) finishStep();
    for (let tapCount = 0; tapCount < 3; tapCount++) tap("One fewer rep");
    finishStep();
    expect(document.querySelector(".workout-cheer")).toBeNull();
  });
});

describe("quitting a workout", () => {
  // Phone browsers that block pop-up dialogs make window.confirm answer "no" at once, without showing anything.
  const blockedConfirm = vi.spyOn(window, "confirm").mockReturnValue(false);

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("quits after the user confirms, even where the browser blocks pop-up dialogs", () => {
    const { onQuit } = startWorkout();
    tap("Start timer");
    tap("Quit");
    tap("Quit workout");

    expect(onQuit).toHaveBeenCalledOnce();
    expect(blockedConfirm).not.toHaveBeenCalled();
  });

  it("keeps the workout going if the user changes their mind", () => {
    const { onQuit } = startWorkout();
    tap("Quit");
    tap("Keep going");

    expect(onQuit).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain("Marching warm-up");
    expect(document.body.textContent).not.toContain("Quit this workout?");
  });
});

describe("seeing the rest of the workout", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  function outlineRows(): string[] {
    const list = document.querySelector<HTMLOListElement>(".upnext-list");
    if (!list || list.hidden) return [];
    return Array.from(list.querySelectorAll("li"), (row) => row.textContent ?? "");
  }

  it("names the next exercise, with the whole list closed until asked for", () => {
    startWorkout();
    expect(document.body.textContent).toContain("Next exercise: Bodyweight squat");
    expect(outlineRows()).toEqual([]);
  });

  it("opens the whole list without stopping the timer, and keeps it open on the next exercise", () => {
    vi.useFakeTimers();
    startWorkout();
    tap("Start timer");
    const clock = document.querySelector(".workout-big")?.textContent;

    tap("See the whole workout");
    const rows = outlineRows();
    expect(rows).toHaveLength(7);
    expect(rows[0]).toMatch(/^▶ Marching warm-up/);
    vi.advanceTimersByTime(2000);
    expect(document.querySelector(".workout-big")?.textContent).not.toBe(clock);
    expect(buttonLabelled("Done early — next")).toBeDefined();

    tap("Done early — next");
    expect(outlineRows()[0]).toMatch(/^✓ Marching warm-up/);
    expect(outlineRows()[1]).toMatch(/^▶ Bodyweight squat/);

    tap("Hide the list");
    expect(outlineRows()).toEqual([]);
  });

  it("says when the current exercise is the last", () => {
    const { onFinish } = startWorkout();
    const heading = () => document.querySelector(".workout-name")?.textContent;
    while (heading() !== "Cool-down stretch" && !onFinish.mock.calls.length) finishStep();
    expect(heading()).toBe("Cool-down stretch");
    expect(document.body.textContent).toContain("Last exercise");
    expect(document.body.textContent).not.toContain("Next exercise:");
  });
});

describe("stepping back to the plan mid-workout", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  const clock = () => document.querySelector(".workout-big")?.textContent;

  it("freezes the countdown while away, and carries on from the same second on resume", () => {
    vi.useFakeTimers();
    const { session, onPause, onQuit } = startWorkout();
    tap("Start timer");
    vi.advanceTimersByTime(5000);
    const whenPaused = clock();

    tap("Back to plan");
    expect(onPause).toHaveBeenCalledOnce();
    expect(onQuit).not.toHaveBeenCalled();
    vi.advanceTimersByTime(60_000);
    expect(clock()).toBe(whenPaused);

    session.resume();
    vi.advanceTimersByTime(1000);
    expect(clock()).not.toBe(whenPaused);
    expect(buttonLabelled("Done early — next")).toBeDefined();
  });

  it("keeps the reps already entered for the set on screen", () => {
    const { session, onFinish } = startWorkout();
    while (!buttonLabelled("One fewer rep")) finishStep();
    tap("One fewer rep");
    const counted = document.querySelector(".repcounter-number")?.textContent;

    tap("Back to plan");
    session.resume();
    expect(document.querySelector(".repcounter-number")?.textContent).toBe(counted);
    while (!onFinish.mock.calls.length) finishStep();
    const firstSet = onFinish.mock.calls[0][0][0];
    expect(firstSet.done[0]).toBe(firstSet.target - 1);
  });
});
