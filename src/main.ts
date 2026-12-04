import "./style.css";
import {
  ACTIVITY_LABEL,
  aerobicMinutes,
  dayLabel,
  daySummary,
  goalNeedsActivity,
  type AerobicActivity,
} from "./activities";
import { addDays, toDateString } from "./dates";
import { EXERCISES, GOAL_LABEL, type DayType, type ExerciseId, type Goal, type Muscle } from "./exercises";
import {
  MAX_DAYS_PER_WEEK,
  MAX_LEVEL,
  MIN_DAYS_PER_WEEK,
  MIN_LEVEL,
  cycleInfo,
  dayExercises,
  easePlan,
  freshState,
  logForDate,
  recordLog,
  schemeText,
  startPlan,
  swapExercise,
  type Effort,
  type Plan,
  type PlanState,
  type Profile,
  type SessionLog,
} from "./plan";
import {
  currentAerobicSession,
  elapsedSeconds,
  finishAerobic,
  startAerobic,
  targetSeconds,
  type AerobicSession,
} from "./aerobicTimer";
import { button, el, onLongPress, videoToggle } from "./dom";
import { createAudioContext, signalTimeUp } from "./sound";
import { musclesText, soreMusclePicker, validSoreMuscles } from "./bodymap";
import {
  canMarkSoreness,
  editPastDay,
  markPastSoreness,
  pastDay,
  pastDayProblem,
  soreness,
  type PastDayChoice,
} from "./pastDays";
import { ASSUMED_WEIGHT_KG, RECENT_DAYS, progressFor, type Progress } from "./progress";
import { quoteForDate } from "./quotes";
import {
  exerciseRepsText,
  lastTimeReps,
  percentOfTarget,
  repsByWeek,
  validReps,
  type ExerciseReps,
} from "./reps";
import {
  DEFAULT_PLAN_NAME,
  MAX_PLAN_NAME_LENGTH,
  activePlan,
  addPlan,
  planNameProblem,
  removePlan,
  renamePlan,
  startingView,
  todayStatus,
  type NamedPlan,
  type TodayStatus,
} from "./plans";
import { loadMuted, loadPlanBook, saveMuted, savePlanBook, type KeyValueStorage } from "./storage";
import { upcomingDays } from "./week";
import { clockText, planWorkout } from "./workout";
import { WorkoutSession } from "./workoutScreen";

const EFFORT_OPTIONS: { value: Effort; button: string; ledger: string }[] = [
  { value: 1, button: "Too easy", ledger: "felt too easy" },
  { value: 2, button: "Easy", ledger: "felt easy" },
  { value: 3, button: "Just right", ledger: "felt about right" },
  { value: 4, button: "Hard", ledger: "felt hard" },
  { value: 5, button: "Too hard", ledger: "felt too hard" },
];
const DEFAULT_EFFORT: Effort = 3;
const TODAY_STATUS_LABEL: Record<TodayStatus, string> = {
  done: "✓ Done",
  skipped: "Skipped",
  rest: "Rest day",
  running: "⏱ In progress",
  "not-yet": "Not yet",
};
const LEDGER_DAYS_SHOWN = 14;
const AEROBIC_TICK_MS = 1000;

function browserStorage(): KeyValueStorage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

const storage = browserStorage();
const book = loadPlanBook(storage);
startingView(book);
/** The open plan's data. Only read while a plan is open; blank while the list or setup is showing. */
let state: PlanState = activePlan(book)?.state ?? freshState();
let showingNewPlanForm = false;
/** The open plan's progress page is showing instead of today's workout. */
let showingProgress = false;
/** The past day open for editing on the progress page. */
let editingPastDate: string | null = null;
/** The last day the progress grid shows when looking at earlier weeks; null shows the weeks up to today. */
let progressGridEnd: string | null = null;
/** The open past day was just saved, so its panel says so. */
let pastDaySaved = false;
/** The plan whose "Delete?" question is showing, on its card or at the bottom of the open plan. */
let confirmingDeleteId: string | null = null;
/** The plan whose name is being edited, on its card or at the top of the open plan. */
let renamingId: string | null = null;
/** A one-time message at the top of the page, such as which plan was just deleted. */
let flashMessage: string | null = null;
let saveFailed = false;
let aerobicTicker: number | undefined;
/** Created when the user taps Start, since phones only allow sound that a tap started. */
let aerobicAudio: AudioContext | null = null;
let confirmingStop = false;
let activeWorkout: WorkoutSession | null = null;
/** The user tapped "Back to plan": the workout is kept, frozen, while they look at the plan. */
let workoutPaused = false;
let justFinishedWorkout = false;
/** Reps from the workout just finished, saved with the day when the user marks it complete. */
let finishedReps: ExerciseReps[] | null = null;
/** A cheer earned on the workout's very last set, shown with "Workout finished". */
let finishCheer: string | null = null;
/** The "Ease every exercise by one level?" question is showing under the plan's name. */
let confirmingEase = false;
/**
 * What the last exercise swap did, shown right under the exercise that was held (where the
 * user's finger is, so it is always on screen) until the next swap or reload.
 */
let swapNotice: { position: number; text: string } | null = null;

const root = document.querySelector<HTMLDivElement>("#app");
if (!root) throw new Error("index.html is missing the #app element");
const app: HTMLDivElement = root;

function persist(): void {
  saveFailed = !savePlanBook(storage, book);
}

/** Opens one plan, or the list of plans when id is null. Clears anything left over from the last plan. */
function showPlan(id: string | null): void {
  // A paused workout belongs to the plan it was started from, so leaving that plan ends it.
  activeWorkout?.discard();
  activeWorkout = null;
  workoutPaused = false;
  book.activeId = id;
  state = activePlan(book)?.state ?? freshState();
  showingProgress = false;
  resetProgressView();
  swapNotice = null;
  justFinishedWorkout = false;
  finishedReps = null;
  finishCheer = null;
  confirmingEase = false;
  confirmingDeleteId = null;
  renamingId = null;
  render();
  window.scrollTo(0, 0);
}

function openNewPlanForm(): void {
  showingNewPlanForm = true;
  flashMessage = null;
  render();
  window.scrollTo(0, 0);
}

function today(): string {
  return toDateString(new Date());
}

function sectionTitle(text: string, tag?: string, heading: "h2" | "h3" = "h2"): HTMLDivElement {
  const title = el("div", "section-title");
  title.append(el(heading, "display", text));
  if (tag) title.append(el("span", "tag", tag));
  return title;
}

/** Makes one button in a group look selected. */
function selectOnly(group: HTMLElement, selected: HTMLElement): void {
  for (const child of Array.from(group.children)) child.classList.remove("active");
  selected.classList.add("active");
}

function render(): void {
  stopAerobicTicker();
  const date = today();
  app.replaceChildren(header(date), el("div", "stripes"));
  if (saveFailed) {
    app.append(
      el(
        "div",
        "notice",
        "Couldn't save to this browser, so your log will be lost when you close the page. Private browsing can cause this.",
      ),
    );
  }

  if (flashMessage) {
    const flash = el("div", "flash", flashMessage);
    flash.setAttribute("role", "status");
    app.append(flash);
    flashMessage = null;
  }

  if (book.plans.length === 0 || showingNewPlanForm) {
    app.append(onboarding());
    return;
  }
  const open = activePlan(book);
  const plan = open?.state.plan;
  if (!open || !plan) {
    app.append(planList(date));
    return;
  }
  if (activeWorkout && !workoutPaused) {
    app.append(activeWorkout.root);
    return;
  }
  if (activeWorkout) app.append(pausedWorkoutBar());
  if (showingProgress) {
    app.append(progressPage(open, date));
    return;
  }
  app.append(planBar(open), dailyQuote(date));
  if (state.coach.lastNote) app.append(coachNote(state.coach.lastNote));
  app.append(weekSection(date), sessionSection(plan, date), ledgerSection(), planActions(open));
}

/** Today and the six days after it, so the user can see what's coming, such as when the next swim is. */
function weekSection(date: string): HTMLDivElement {
  const section = el("div", "section week");
  section.append(sectionTitle("Next 7 days"));
  const list = el("ol", "week-list");
  for (const day of upcomingDays(state, date)) {
    const isToday = day.date === date;
    const row = el("li", `week-day week-${day.dayType === "rest" ? "rest" : "train"}${isToday ? " today" : ""}`);
    const [, month, dayOfMonth] = day.date.split("-").map(Number);
    row.append(
      el("span", "week-date", `${day.weekday} ${month}/${dayOfMonth}`),
      el("span", "week-summary", day.summary),
    );
    if (isToday) {
      const status = todayStatus(state, date);
      // The row already says "Rest day", so the badge doesn't repeat it.
      const label = status === "rest" ? "Today" : `Today · ${TODAY_STATUS_LABEL[status]}`;
      row.append(el("span", `status-badge status-badge-${status}`, label));
    }
    list.append(row);
  }
  section.append(list, el("p", "sub week-note", "The coach may adjust days ahead after your weekly review."));
  return section;
}

/** The home page when there are several plans: one card per plan, with what it has on today. */
function planList(date: string): HTMLDivElement {
  const section = el("div", "section");
  section.append(sectionTitle("Your plans", `${book.plans.length} plans`));
  section.append(el("p", "sub", "Tap a plan to open today's workout and its ledger."));
  for (const entry of book.plans) section.append(planCard(entry, date));
  const addButton = button("btn", "+ Add a new plan", openNewPlanForm);
  addButton.style.marginTop = "18px";
  section.append(addButton);
  return section;
}

/**
 * One plan on the home page: tap the card to open it, or Rename / Delete it without opening it.
 * These are separate buttons side by side, because a button can't hold another button.
 */
function planCard(entry: NamedPlan, date: string): HTMLDivElement {
  const card = el("div", "plancard");
  if (renamingId === entry.id) {
    card.append(renameForm(entry));
    return card;
  }
  const openButton = button("plancard-open", "", () => showPlan(entry.id));
  openButton.append(el("span", "plancard-name", entry.name));
  const { profile, plan } = entry.state;
  if (profile && plan) {
    const { dayType } = cycleInfo(plan, date);
    const status = todayStatus(entry.state, date);
    openButton.append(
      el("span", `status-badge status-badge-${status}`, TODAY_STATUS_LABEL[status]),
      el("span", "plancard-today", `Today: ${daySummary(dayType, profile, plan.level)}`),
      el("span", "plancard-meta", `${GOAL_LABEL[profile.goal]} · level ${plan.level}/${MAX_LEVEL}`),
    );
  }
  const actions = el("div", "plancard-actions");
  const renameButton = button("plancard-action", "Rename", () => startRename(entry));
  renameButton.setAttribute("aria-label", `Rename ${entry.name}`);
  const deleteButton = button("plancard-action plancard-delete", "Delete", () => askToDelete(entry));
  deleteButton.setAttribute("aria-label", `Delete ${entry.name}`);
  actions.append(renameButton, deleteButton);
  card.append(openButton, actions);
  if (confirmingDeleteId === entry.id) card.append(deletePrompt(entry));
  return card;
}

function startRename(entry: NamedPlan): void {
  renamingId = entry.id;
  confirmingDeleteId = null;
  render();
  const input = document.querySelector<HTMLInputElement>(".rename-form input");
  input?.focus();
  input?.select();
}

/** Edits a plan's name in place, on its card or at the top of the open plan. Enter saves, Escape cancels. */
function renameForm(entry: NamedPlan): HTMLDivElement {
  const form = el("div", "rename-form");
  const label = el("label", "field-label", "New name");
  label.htmlFor = "rename-plan";
  const input = el("input", "textinput");
  input.id = "rename-plan";
  input.type = "text";
  input.maxLength = MAX_PLAN_NAME_LENGTH;
  input.autocomplete = "off";
  input.value = entry.name;
  const error = el("p", "field-error");
  error.id = "rename-plan-error";
  error.setAttribute("role", "alert");
  input.setAttribute("aria-describedby", error.id);

  const cancel = (): void => {
    renamingId = null;
    render();
  };
  const save = (): void => {
    const problem = renamePlan(book, entry.id, input.value);
    if (problem) {
      error.textContent = problem;
      input.focus();
      return;
    }
    renamingId = null;
    persist();
    flashMessage = `Renamed to "${entry.name}".`;
    render();
  };
  input.addEventListener("input", () => {
    error.textContent = "";
  });
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") save();
    if (event.key === "Escape") cancel();
  });

  const actions = el("div", "actionrow");
  actions.append(button("btn small", "Save name", save), button("btn secondary small", "Cancel", cancel));
  form.append(label, input, error, actions);
  return form;
}

/** Shows the "Delete?" question for one plan, scrolled into view, starting on the safe choice. */
function askToDelete(entry: NamedPlan): void {
  confirmingDeleteId = entry.id;
  renamingId = null;
  render();
  const prompt = document.querySelector(".delete-confirm");
  prompt?.scrollIntoView({ block: "nearest" });
  // Start on the safe choice, so a stray Enter keeps the plan.
  prompt?.querySelector<HTMLButtonElement>(".btn.secondary")?.focus({ preventScroll: true });
}

/** Asks inside the page rather than with window.confirm, which some phone browsers block. */
function deletePrompt(entry: NamedPlan): HTMLDivElement {
  const prompt = el("div", "delete-confirm");
  prompt.setAttribute("role", "alertdialog");
  prompt.setAttribute("aria-label", `Delete "${entry.name}"?`);
  prompt.append(el("p", undefined, `Delete "${entry.name}"? Its workouts and log will be gone for good.`));
  const actions = el("div", "actionrow");
  actions.append(
    button("btn secondary small", "Keep it", () => {
      confirmingDeleteId = null;
      render();
    }),
    button("btn small", "Delete plan", () => {
      removePlan(book, entry.id);
      persist();
      flashMessage = `Deleted "${entry.name}".`;
      showPlan(book.activeId);
    }),
  );
  prompt.append(actions);
  return prompt;
}

/** The open plan's name, with a way back to the list when there is more than one plan. */
function planBar(open: NamedPlan): HTMLDivElement {
  const bar = el("div", "planbar");
  if (book.plans.length > 1) bar.append(button("planbar-back", "← All plans", () => showPlan(null)));
  if (renamingId === open.id) {
    bar.append(renameForm(open));
    return bar;
  }
  const nameRow = el("div", "planbar-row");
  const renameButton = button("plancard-action", "Rename", () => startRename(open));
  renameButton.setAttribute("aria-label", `Rename ${open.name}`);
  nameRow.append(el("h2", "display planbar-name", open.name), renameButton);
  bar.append(nameRow, button("btn secondary small progress-open", "See your progress", () => toggleProgress(true)));
  bar.append(confirmingEase ? easePrompt() : button("ease-link", "Unwell or injured? Ease my plan", askToEase));
  return bar;
}

function askToEase(): void {
  confirmingEase = true;
  render();
  document.querySelector<HTMLButtonElement>(".ease-confirm .btn.secondary")?.focus();
}

/** Asks before easing, inside the page (phone browsers can block pop-ups). */
function easePrompt(): HTMLDivElement {
  const prompt = el("div", "delete-confirm ease-confirm");
  prompt.setAttribute("role", "alertdialog");
  prompt.setAttribute("aria-label", "Ease every exercise by one level?");
  const level = state.plan?.level ?? MIN_LEVEL;
  prompt.append(
    el(
      "p",
      undefined,
      level <= MIN_LEVEL
        ? "Your plan is already at its easiest level. Take a rest day if you need one."
        : `Ease every exercise by one level, from level ${level} to ${level - 1}? The coach will raise it again after an easy week.`,
    ),
  );
  const actions = el("div", "actionrow");
  if (level > MIN_LEVEL) {
    actions.append(
      button("btn small", "Ease my plan", () => {
        easePlan(state);
        confirmingEase = false;
        persist();
        render();
        document.querySelector(".coachnote")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }),
    );
  }
  actions.append(
    button("btn secondary small", level > MIN_LEVEL ? "Keep it" : "OK", () => {
      confirmingEase = false;
      render();
    }),
  );
  prompt.append(actions);
  return prompt;
}

function resetProgressView(): void {
  editingPastDate = null;
  progressGridEnd = null;
  pastDaySaved = false;
}

function toggleProgress(show: boolean): void {
  showingProgress = show;
  resetProgressView();
  render();
  window.scrollTo(0, 0);
}

/** The open plan's record so far: days trained, time moving, and an estimate of calories burned. */
function progressPage(open: NamedPlan, date: string): HTMLDivElement {
  const progress = progressFor(state, date, progressGridEnd ?? date);
  const page = el("div", "section progress");
  page.append(button("planbar-back", "← Back to today", () => toggleProgress(false)));
  page.append(sectionTitle("Your progress", open.name));

  const tiles = el("div", "progress-tiles");
  tiles.append(
    statTile(String(progress.daysTrained), progress.daysTrained === 1 ? "day trained" : "days trained",
      `in the ${progress.daysSinceStart} ${progress.daysSinceStart === 1 ? "day" : "days"} since you started`),
    statTile(String(progress.activeMinutes), "minutes moving", "estimated for in-app workouts"),
    statTile(progress.calories.toLocaleString(), "calories burned", "estimated"),
  );
  page.append(tiles);

  if (progress.daysTrained === 0 && progress.calories === 0) {
    page.append(
      el(
        "div",
        "empty",
        "No workouts finished yet. Finish today's session, or tap a past day below to fill one in.",
      ),
    );
  } else {
    const burn = el("div", "progress-burn");
    burn.append(
      el("p", "progress-burn-text", `That's about ${progress.fatGrams} g of body fat — the energy in ${progress.bananas} bananas.`),
      el("div", "progress-bananas", bananaRow(progress.bananas)),
      el(
        "p",
        "progress-burn-caveat",
        "This is only a rough estimate of the energy you used. It doesn't mean you've lost that much weight.",
      ),
    );
    page.append(burn);
  }

  page.append(repsSection(date), progressGrid(progress, date));
  if (editingPastDate) page.append(pastDayPanel(editingPastDate, date));

  page.append(
    el(
      "p",
      "sub progress-note",
      `Calories are estimates for a ${ASSUMED_WEIGHT_KG} kg adult. Swims, runs, and other timed sessions use the minutes you timed; in-app workouts count as a typical 20–25 minutes.`,
    ),
  );
  return page;
}

const REPS_WEEKS_SHOWN = 4;
const WEEK_NAMES = ["This week", "Last week", "2 weeks ago", "3 weeks ago"];

/** Reps done against the target in each of the last four weeks, as a bar and a percentage. */
function repsSection(date: string): HTMLDivElement {
  const section = el("div", "progress-reps");
  section.append(el("h3", "display progress-subtitle", "Reps vs target"));
  const weeks = repsByWeek(state.logs, date, REPS_WEEKS_SHOWN);
  if (weeks.every((week) => week.target === 0)) {
    section.append(
      el("p", "sub", "Do a workout with Start workout and your reps will show here, compared with the target."),
    );
    return section;
  }
  weeks.forEach((week, index) => {
    const percent = percentOfTarget(week);
    const row = el("div", "reps-week");
    row.append(el("span", "reps-week-name", WEEK_NAMES[index]));
    const bar = el("div", "reps-bar");
    if (percent !== null) {
      const fill = el("div", `reps-bar-fill${percent >= 100 ? " full" : ""}`);
      fill.style.width = `${Math.min(100, percent)}%`;
      bar.append(fill);
    }
    row.append(
      bar,
      el("span", "reps-week-value", percent === null ? "nothing recorded" : `${percent}% · ${week.done} of ${week.target} reps`),
    );
    section.append(row);
  });
  section.append(el("p", "sub progress-legend", "Each week is the 7 days ending on the same weekday as today."));
  return section;
}

/** "Tue, Nov 24" */
function shortDate(date: string): string {
  return new Date(`${date}T00:00:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}

/** Four weeks of squares, one per day; tapping a day opens it for editing below the grid. */
function progressGrid(progress: Progress, date: string): HTMLDivElement {
  const section = el("div", "progress-history");
  const days = progress.recentDays;
  const lookingBack = progressGridEnd !== null;
  let gridTitle = progress.hasEarlierDays ? "Last 4 weeks" : "Since you started";
  if (lookingBack && days.length) gridTitle = `${shortDate(days[0].date)} – ${shortDate(days[days.length - 1].date)}`;
  section.append(el("h3", "display progress-subtitle", gridTitle));

  if (progress.hasEarlierDays || lookingBack) {
    const paging = el("div", "progress-paging");
    const gridEnd = progressGridEnd ?? date;
    const earlier = button("btn secondary small", "← Earlier", () => showGridEnding(addDays(gridEnd, -RECENT_DAYS)));
    earlier.disabled = !progress.hasEarlierDays;
    const later = button("btn secondary small", "Later →", () => {
      const next = addDays(gridEnd, RECENT_DAYS);
      showGridEnding(next >= date ? null : next);
    });
    later.disabled = !lookingBack;
    paging.append(earlier, later);
    section.append(paging);
  }

  if (days.length) {
    // The grid starts on whatever weekday its first day is, so the letters follow from it.
    const weekdays = el("div", "progress-grid progress-weekdays");
    weekdays.setAttribute("aria-hidden", "true");
    for (let column = 0; column < 7; column++) {
      const weekday = new Date(`${addDays(days[0].date, column)}T00:00:00`).toLocaleDateString("en-US", { weekday: "narrow" });
      weekdays.append(el("span", undefined, weekday));
    }
    section.append(weekdays);
  }

  const grid = el("div", "progress-grid");
  grid.setAttribute("role", "group");
  grid.setAttribute("aria-label", `Days ${gridTitle.toLowerCase()}. Tap a day to change what's logged.`);
  for (const day of days) {
    const classes = ["progress-day"];
    if (day.trained) classes.push("trained");
    if (day.date === date) classes.push("today");
    if (day.date === editingPastDate) classes.push("selected");
    const cell = button(classes.join(" "), "", () => selectPastDate(day.date));
    cell.setAttribute("aria-label", `${shortDate(day.date)}${day.trained ? ", trained" : ""}`);
    cell.setAttribute("aria-pressed", String(day.date === editingPastDate));
    grid.append(cell);
  }
  section.append(
    grid,
    el(
      "p",
      "sub progress-legend",
      "Filled squares are days you finished a workout. The outlined one is today. Tap a past day to fix what's logged.",
    ),
  );
  return section;
}

function showGridEnding(end: string | null): void {
  progressGridEnd = end;
  editingPastDate = null;
  pastDaySaved = false;
  render();
}

function selectPastDate(date: string): void {
  editingPastDate = editingPastDate === date ? null : date;
  pastDaySaved = false;
  render();
  document.querySelector(".pastday")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

/** One past day: what the plan had, what's logged, and a way to change it. */
function pastDayPanel(date: string, todayDate: string): HTMLDivElement {
  const panel = el("div", "pastday");
  const title = sectionTitle(shortDate(date), undefined, "h3");
  title.append(button("pastday-close", "Close", () => selectPastDate(date)));
  panel.append(title);

  const problem = pastDayProblem(state, date, todayDate);
  const day = pastDay(state, date);
  if (problem || !day) {
    panel.append(el("p", "sub", problem ?? "This day can't be changed."));
    return panel;
  }

  const planned = el("p", "pastday-line");
  planned.append(el("b", undefined, "Plan: "), dayLabel(day.dayType, state.profile));
  const logged = el("p", "pastday-line");
  logged.append(el("b", undefined, "Logged: "), day.log ? logNotes(day.log) || "rest" : "nothing");
  panel.append(planned, logged);
  const reps = day.log ? repsLine(day.log) : "";
  if (reps) {
    const repsLogged = el("p", "pastday-line");
    repsLogged.append(el("b", undefined, "Reps: "), reps);
    panel.append(repsLogged);
  }

  const savedNote = el("p", "pastday-saved", pastDaySaved ? "✓ Saved" : "");
  savedNote.setAttribute("role", "status");
  const error = el("p", "field-error");
  /** Shows a refusal, or saves and redraws with "✓ Saved". */
  const finishSave = (refused: string | null): void => {
    if (refused) {
      error.textContent = refused;
      return;
    }
    persist();
    pastDaySaved = true;
    render();
  };
  let pickedSore: Muscle[] | null = null;
  const pickSore = (muscles: Muscle[]): void => {
    pickedSore = muscles;
    savedNote.textContent = "";
  };

  if (day.choices.length === 0) {
    if (day.dayType === "rest") {
      panel.append(el("p", "sub", "A rest day, so there's nothing to log."));
      return panel;
    }
    panel.append(el("p", "sub", "The timer recorded this session, so its result stays as it is."));
    if (canMarkSoreness(day)) {
      const actions = el("div", "actionrow");
      actions.append(
        button("btn", "Save soreness", () => finishSave(markPastSoreness(state, date, todayDate, pickedSore))),
      );
      panel.append(soreField(day.log?.soreMuscles ?? [], pickSore), actions, error, savedNote);
    }
    return panel;
  }

  let choice: PastDayChoice = day.log?.status === "done" || day.log?.status === "skipped" ? day.log.status : "none";
  let effort = day.log?.effort ?? null;
  // How it felt and where it's sore only apply to a day the user trained.
  const effortField = el("div", "pastday-effort");
  effortField.append(
    el("label", "field-label", "How did it feel?"),
    effortPicker(effort, (picked) => {
      effort = picked;
      savedNote.textContent = "";
    }),
    soreField(day.log?.soreMuscles ?? [], pickSore),
  );
  effortField.hidden = choice !== "done";

  const choiceRow = el("div", "pillrow");
  for (const option of day.choices) {
    const pill = button(`pill${choice === option ? " active" : ""}`, PAST_DAY_CHOICE_LABEL[option], () => {
      choice = option;
      selectOnly(choiceRow, pill);
      effortField.hidden = choice !== "done";
      savedNote.textContent = "";
    });
    choiceRow.append(pill);
  }
  panel.append(choiceRow);
  if (day.dayType === "aerobic") {
    panel.append(
      el(
        "p",
        "sub pastday-hint",
        `A ${dayLabel("aerobic", state.profile).toLowerCase()} only counts as done when the app timed it, so a missed one can be marked skipped.`,
      ),
    );
  }
  panel.append(effortField);

  const actions = el("div", "actionrow");
  actions.append(
    button("btn", "Save", () => finishSave(editPastDay(state, date, todayDate, choice, effort, pickedSore))),
  );
  panel.append(actions, error, savedNote);
  return panel;
}

const PAST_DAY_CHOICE_LABEL: Record<PastDayChoice, string> = {
  done: "Done",
  skipped: "Skipped",
  none: "Not logged",
};

function statTile(value: string, label: string, detail: string): HTMLDivElement {
  const tile = el("div", "progress-tile");
  tile.append(el("div", "display progress-value", value), el("div", "progress-label", label), el("div", "progress-detail", detail));
  return tile;
}

const MAX_BANANAS_SHOWN = 20;

/** One banana per banana's worth of energy, so a growing total is something to see. */
function bananaRow(bananas: number): string {
  const whole = Math.max(1, Math.round(bananas));
  const shown = "🍌".repeat(Math.min(whole, MAX_BANANAS_SHOWN));
  return whole > MAX_BANANAS_SHOWN ? `${shown} +${whole - MAX_BANANAS_SHOWN}` : shown;
}

function dailyQuote(date: string): HTMLElement {
  const quote = quoteForDate(date);
  const box = el("figure", "dailyquote");
  const caption = el("figcaption");
  caption.append(el("b", undefined, quote.athlete), ` · ${quote.sport}`);

  const about = el("div", "dailyquote-about");
  const highlights = el("ul");
  for (const highlight of quote.highlights) highlights.append(el("li", undefined, highlight));
  const moreLink = el("a", undefined, `Read more about ${quote.athlete} on Wikipedia ↗`);
  moreLink.href = quote.moreInfoUrl;
  moreLink.target = "_blank";
  moreLink.rel = "noopener noreferrer";
  about.append(highlights, moreLink);

  const aboutLabel = `About ${quote.athlete}`;
  const aboutToggle = button("lane-info-toggle", aboutLabel, () => {
    const open = about.classList.toggle("open");
    aboutToggle.textContent = open ? "Hide" : aboutLabel;
    aboutToggle.setAttribute("aria-expanded", String(open));
  });
  aboutToggle.setAttribute("aria-expanded", "false");

  box.append(
    el("span", "dailyquote-label", "Today's push"),
    el("blockquote", undefined, `“${quote.text}”`),
    caption,
    aboutToggle,
    about,
  );
  return box;
}

function header(date: string): HTMLDivElement {
  const wrap = el("div", "lanehead");
  wrap.append(el("h1", undefined, "Lane One"));
  const meta = el("div", "meta");
  if (activePlan(book) && !showingNewPlanForm && state.profile && state.plan) {
    const cycle = cycleInfo(state.plan, date);
    meta.append(
      `week ${cycle.week} · day ${cycle.dayNumber}`,
      el("br"),
      `${GOAL_LABEL[state.profile.goal]} · level ${state.plan.level}/${MAX_LEVEL}`,
    );
  } else {
    meta.textContent = "a training log for first-timers";
  }
  wrap.append(meta);
  return wrap;
}

function coachNote(text: string): HTMLDivElement {
  const box = el("div", "coachnote");
  box.append(el("b", undefined, "Coach note"), text);
  return box;
}

function onboarding(): HTMLDivElement {
  const isFirstPlan = book.plans.length === 0;
  const section = el("div", "section");
  section.append(sectionTitle(isFirstPlan ? "Set up your plan" : "Add a new plan"));
  section.append(
    el(
      "p",
      "sub",
      isFirstPlan
        ? "Answer a few questions once. From here on, the plan adjusts itself based on how your sessions go — you won't need to rebuild it."
        : "Name this plan and answer a few questions. Your other plans and their logs stay just as they are.",
    ),
  );

  const closeForm = (): void => {
    showingNewPlanForm = false;
    render();
  };
  if (!isFirstPlan) {
    const cancelTop = button("btn secondary", "Cancel", closeForm);
    cancelTop.style.marginBottom = "22px";
    section.append(cancelTop);
  }

  const nameField = el("div", "field");
  const nameLabel = el("label", undefined, "Plan name");
  nameLabel.htmlFor = "plan-name";
  const nameInput = el("input", "textinput");
  nameInput.id = "plan-name";
  nameInput.type = "text";
  nameInput.maxLength = MAX_PLAN_NAME_LENGTH;
  nameInput.autocomplete = "off";
  nameInput.value = isFirstPlan ? DEFAULT_PLAN_NAME : "";
  nameInput.placeholder = "For example: Mom, Morning runs, Marathon prep";
  const nameError = el("p", "field-error");
  nameError.id = "plan-name-error";
  nameError.setAttribute("role", "alert");
  nameInput.setAttribute("aria-describedby", nameError.id);
  nameInput.addEventListener("input", () => {
    nameError.textContent = "";
  });
  nameField.append(nameLabel, nameInput, nameError);
  section.append(nameField);

  const draft: Profile = { goal: "general", daysPerWeek: 3 };

  // Only asked for plan types with aerobic days, so it starts hidden. Nothing is chosen for the user.
  const activityField = el("div", "field");
  activityField.hidden = true;
  activityField.append(el("label", undefined, "Which activity? You'll do it on every aerobic day of this plan."));
  const activityPills = el("div", "pillrow");
  for (const activity of Object.keys(ACTIVITY_LABEL) as AerobicActivity[]) {
    const pill = button("pill", ACTIVITY_LABEL[activity], () => {
      draft.activity = activity;
      activityError.textContent = "";
      selectOnly(activityPills, pill);
    });
    activityPills.append(pill);
  }
  const activityError = el("p", "field-error");
  activityError.setAttribute("role", "alert");
  activityField.append(activityPills, activityError);

  const goalField = el("div", "field");
  goalField.append(el("label", undefined, "What are you training toward?"));
  const goalPills = el("div", "pillrow");
  for (const goal of Object.keys(GOAL_LABEL) as Goal[]) {
    const pill = button(`pill${goal === draft.goal ? " active" : ""}`, GOAL_LABEL[goal], () => {
      draft.goal = goal;
      activityField.hidden = !goalNeedsActivity(goal);
      selectOnly(goalPills, pill);
    });
    goalPills.append(pill);
  }
  goalField.append(goalPills);
  section.append(goalField, activityField);

  const daysField = el("div", "field");
  const daysLabel = el("label", undefined, "How many days a week can you realistically train?");
  daysLabel.htmlFor = "days-per-week";
  const daysValue = el("div", "rangeval", `${draft.daysPerWeek} days / week`);
  const daysRange = el("input");
  daysRange.id = "days-per-week";
  daysRange.type = "range";
  daysRange.min = String(MIN_DAYS_PER_WEEK);
  daysRange.max = String(MAX_DAYS_PER_WEEK);
  daysRange.value = String(draft.daysPerWeek);
  daysRange.addEventListener("input", () => {
    draft.daysPerWeek = Number(daysRange.value);
    daysValue.textContent = `${draft.daysPerWeek} days / week`;
  });
  daysField.append(daysLabel, daysValue, daysRange);
  section.append(daysField);

  const actions = el("div", "actionrow");
  actions.append(
    button("btn", isFirstPlan ? "Build my plan" : "Add this plan", () => {
      const problem = planNameProblem(book, nameInput.value);
      if (problem) {
        nameError.textContent = problem;
        nameInput.focus();
        return;
      }
      const needsActivity = goalNeedsActivity(draft.goal);
      if (needsActivity && !draft.activity) {
        activityError.textContent = "Pick the activity you'd like to do on aerobic days.";
        activityField.scrollIntoView({ block: "nearest" });
        return;
      }
      const profile: Profile = needsActivity ? draft : { goal: draft.goal, daysPerWeek: draft.daysPerWeek };
      const newState = freshState();
      startPlan(newState, profile, today());
      const entry = addPlan(book, nameInput.value.trim(), newState);
      showingNewPlanForm = false;
      persist();
      showPlan(entry.id);
    }),
  );
  if (!isFirstPlan) actions.append(button("btn secondary", "Cancel", closeForm));
  section.append(actions);
  return section;
}

function saveLog(entry: SessionLog): void {
  recordLog(state, entry);
  justFinishedWorkout = false;
  finishedReps = null;
  finishCheer = null;
  persist();
  render();
}

/** Sits at the top of the plan page while a workout is paused, so getting back is one tap. */
function pausedWorkoutBar(): HTMLDivElement {
  const bar = el("div", "paused-bar");
  bar.setAttribute("role", "status");
  bar.append(
    el("span", "paused-bar-text", "Workout paused — your place and reps are kept."),
    button("btn small", "Resume workout", resumeWorkout),
  );
  return bar;
}

function resumeWorkout(): void {
  if (!activeWorkout) return;
  workoutPaused = false;
  activeWorkout.resume();
  render();
  window.scrollTo(0, 0);
}

function startWorkout(plan: Plan, dayType: DayType): void {
  const { steps, exerciseCount } = planWorkout(plan, dayType);
  activeWorkout = new WorkoutSession(steps, exerciseCount, {
    muted: loadMuted(storage),
    onMutedChange: (muted) => {
      saveMuted(storage, muted);
    },
    onPause: () => {
      workoutPaused = true;
      render();
      window.scrollTo(0, 0);
    },
    onQuit: () => {
      activeWorkout = null;
      render();
    },
    lastTime: lastTimeReps(state.logs, today()),
    onFinish: (reps, cheer) => {
      activeWorkout = null;
      justFinishedWorkout = true;
      finishedReps = reps;
      finishCheer = cheer;
      render();
      document.querySelector(".logcard")?.scrollIntoView({ behavior: "smooth", block: "start" });
    },
  });
  render();
  window.scrollTo(0, 0);
}

function sessionSection(plan: Plan, date: string): HTMLDivElement {
  const section = el("div", "section");
  const { dayType } = cycleInfo(plan, date);
  const todaysLog = logForDate(state, date);
  section.append(sectionTitle("Today", dayLabel(dayType, state.profile)));

  if (dayType === "aerobic") {
    section.append(aerobicBlock(plan, date, todaysLog));
    // How it felt is asked only after a finished session; the timer is the only way to "done".
    if (todaysLog?.status === "done") section.append(logCard(date, dayType, todaysLog));
    return section;
  }

  if (dayType === "rest") {
    const restBlock = el("div", "rest-block");
    restBlock.append(
      el("div", "display", "Scheduled rest"),
      el(
        "p",
        undefined,
        "No session today — recovery is part of the plan, not a break from it. Light walking or stretching is fine if you feel like moving.",
      ),
    );
    section.append(restBlock);
    if (todaysLog) {
      section.append(el("p", "sub logged-message", "Logged."));
    } else {
      const logRest = button("btn secondary", "Mark rest day logged", () =>
        saveLog({ date, dayType: "rest", status: "rest", effort: null, sore: false }),
      );
      logRest.style.marginTop = "14px";
      section.append(logRest);
    }
    return section;
  }

  section.append(
    activeWorkout
      ? button("btn workout-start", "Resume workout", resumeWorkout)
      : button("btn workout-start", "Start workout", () => startWorkout(plan, dayType)),
  );
  section.append(el("p", "sub swap-hint", "Don't like an exercise? Press and hold it to swap in a similar one."));
  dayExercises(dayType, plan).forEach((exerciseId, index) => {
    const row = exerciseRow(exerciseId, index + 1, plan);
    onLongPress(row, () => swapOut(plan, dayType, exerciseId, index));
    section.append(row);
    if (swapNotice?.position === index) {
      const notice = el("div", "swap-message", swapNotice.text);
      notice.setAttribute("role", "status");
      section.append(notice);
    }
  });
  section.append(logCard(date, dayType, todaysLog));
  return section;
}

/**
 * An aerobic day: one activity for a set time, in place of the exercise list. The timer is the
 * only way to mark it done, and only once the whole time is reached without stopping.
 */
function aerobicBlock(plan: Plan, date: string, todaysLog: SessionLog | undefined): HTMLDivElement {
  const block = el("div", "aerobic-block");
  const activity = state.profile?.activity;
  const target = targetSeconds(state);
  if (!activity || target === null) {
    block.append(el("p", undefined, "This plan has no activity chosen. Add a new plan to pick one."));
    return block;
  }
  const label = ACTIVITY_LABEL[activity];
  const minutes = aerobicMinutes(activity, plan.level);
  block.append(el("div", "display aerobic-target", `${label} · ${minutes} min`));

  const { session, droppedFrom } = currentAerobicSession(state, date);
  if (droppedFrom) {
    persist();
    const [, month, day] = droppedFrom.split("-").map(Number);
    block.append(
      el("p", "aerobic-note", `A timer started on ${month}/${day} was still running, so it wasn't counted.`),
    );
  }

  if (todaysLog?.status === "done") {
    block.append(el("p", "aerobic-done", `✓ Done: ${todaysLog.minutes ?? minutes} minutes without a break.`));
    return block;
  }
  if (session) {
    block.append(...aerobicRunning(session, target, label));
    return block;
  }

  block.append(
    el(
      "p",
      undefined,
      `Keep going for ${minutes} minutes without a break, at a pace where you can still talk in short sentences. Stopping early leaves today unfinished.`,
    ),
  );
  if (todaysLog?.status === "unfinished") {
    block.append(
      el("p", "aerobic-note", `Stopped at ${todaysLog.minutes ?? 0} min earlier today. You can start again any time today.`),
    );
  }
  if (todaysLog?.status === "skipped") block.append(el("p", "aerobic-note", "Logged as skipped today."));
  const actions = el("div", "actionrow");
  actions.append(
    button("btn", `Start ${label.toLowerCase()}`, () => {
      startAerobic(state, date, Date.now());
      aerobicAudio = createAudioContext();
      persist();
      render();
    }),
  );
  if (todaysLog?.status !== "skipped") {
    actions.append(
      button("btn secondary", "Skip today", () =>
        saveLog({ date, dayType: "aerobic", status: "skipped", effort: null, sore: false }),
      ),
    );
  }
  block.append(actions);
  return block;
}

/** The running timer: elapsed time against the target, and Stop (before it) or Finish (after it). */
function aerobicRunning(session: AerobicSession, target: number, label: string): HTMLElement[] {
  const elapsed = elapsedSeconds(session, Date.now());
  const reached = elapsed >= target;
  const clock = el("div", "display aerobic-clock", `${clockText(elapsed)} of ${clockText(target)}`);
  clock.setAttribute("role", "timer");
  const track = el("div", "aerobic-progress");
  const fill = el("div", "aerobic-progress-fill");
  fill.style.width = `${Math.min(100, (elapsed / target) * 100)}%`;
  track.append(fill);
  const status = el(
    "p",
    "aerobic-note",
    reached
      ? "Target reached ✓ Keep going if you like; tap Finish when you stop."
      : "You can lock your phone. The timer keeps the right time; open the app again when you stop.",
  );

  const finish = (): void => {
    const entry = finishAerobic(state, Date.now());
    confirmingStop = false;
    if (entry?.status === "done") justFinishedWorkout = true;
    if (entry?.status === "unfinished") {
      flashMessage = `${label} stopped at ${entry.minutes} min, so today stays unfinished. You can start again any time today.`;
    }
    persist();
    render();
  };

  const parts: HTMLElement[] = [clock, track, status];
  if (reached) {
    parts.push(button("btn", "Finish", finish));
  } else if (confirmingStop) {
    const prompt = el("div", "delete-confirm");
    prompt.setAttribute("role", "alertdialog");
    prompt.append(el("p", undefined, `Stop at ${clockText(elapsed)}? Today stays unfinished.`));
    const actions = el("div", "actionrow");
    actions.append(
      button("btn secondary small", "Keep going", () => {
        confirmingStop = false;
        render();
      }),
      button("btn small", "Stop", finish),
    );
    prompt.append(actions);
    parts.push(prompt);
  } else {
    parts.push(
      button("btn secondary", "Stop", () => {
        confirmingStop = true;
        render();
      }),
    );
  }

  startAerobicTicker(session, target, reached);
  return parts;
}

/** Updates the running clock every second, and beeps and switches to Finish when the target is reached. */
function startAerobicTicker(session: AerobicSession, target: number, alreadyReached: boolean): void {
  stopAerobicTicker();
  aerobicTicker = window.setInterval(() => {
    const elapsed = elapsedSeconds(session, Date.now());
    const clock = document.querySelector(".aerobic-clock");
    if (clock) clock.textContent = `${clockText(elapsed)} of ${clockText(target)}`;
    const fill = document.querySelector<HTMLElement>(".aerobic-progress-fill");
    if (fill) fill.style.width = `${Math.min(100, (elapsed / target) * 100)}%`;
    if (!alreadyReached && elapsed >= target) {
      signalTimeUp(aerobicAudio, loadMuted(storage));
      confirmingStop = false;
      render();
    }
  }, AEROBIC_TICK_MS);
}

function stopAerobicTicker(): void {
  window.clearInterval(aerobicTicker);
  aerobicTicker = undefined;
}

function swapOut(plan: Plan, dayType: DayType, exerciseId: ExerciseId, position: number): void {
  const result = swapExercise(plan, dayType, exerciseId);
  const name = EXERCISES[exerciseId].name;
  if (result.kind === "swapped") {
    const text = `Swapped ${name} for ${EXERCISES[result.replacement].name}. Hold it again for another option.`;
    swapNotice = { position, text };
    persist();
  } else {
    const text = `${name} has no good substitute here — it's an important part of this workout, so just try your best. Going slower or doing fewer reps is fine.`;
    swapNotice = { position, text };
  }
  render();
}

function exerciseRow(exerciseId: ExerciseId, position: number, plan: Plan): HTMLDivElement {
  const exercise = EXERCISES[exerciseId];
  const row = el("div", "lane");
  row.append(el("div", "lane-num", String(position).padStart(2, "0")));

  const body = el("div", "lane-body");
  body.append(
    el("div", "lane-name", exercise.name),
    el("div", "lane-scheme", schemeText(exerciseId, plan.level, plan.repEases?.[exerciseId] ?? 0)),
  );

  const info = el("div", "lane-info");
  for (const [label, text] of [
    ["Target: ", exercise.target],
    ["How: ", exercise.cue],
    ["Watch for: ", exercise.mistake],
  ]) {
    const line = el("div");
    line.append(el("b", undefined, label), text);
    info.append(line);
  }
  const infoToggle = button("lane-info-toggle", "How do I do this?", () => {
    const open = info.classList.toggle("open");
    infoToggle.textContent = open ? "Hide details" : "How do I do this?";
    infoToggle.setAttribute("aria-expanded", String(open));
  });
  infoToggle.setAttribute("aria-expanded", "false");

  const video = videoToggle(exercise.video);
  const toggles = el("div", "lane-toggles");
  toggles.append(infoToggle, video.toggle);
  body.append(toggles, info, video.slot);
  row.append(body);
  return row;
}

function logCard(date: string, dayType: DayType, existingLog: SessionLog | undefined): HTMLDivElement {
  const card = el("div", "logcard");
  const title = sectionTitle("Log this session", undefined, "h3");
  title.classList.add("logcard-title");
  card.append(title);
  const isAerobic = dayType === "aerobic";
  if (justFinishedWorkout && (isAerobic || !existingLog)) {
    card.append(
      coachNote(
        isAerobic
          ? "Session finished — nice work. Tell the coach how it felt; it saves as you tap."
          : `Workout finished — nice work.${finishCheer ? ` ${finishCheer}` : ""} Tell the coach how it went, then tap Mark complete.`,
      ),
    );
  }

  if (existingLog?.status === "done") {
    card.append(...completedLogControls(existingLog, isAerobic));
    return card;
  }

  let effort = existingLog?.effort ?? null;
  /** Null until the user taps the body, so saving without tapping keeps what was there. */
  let pickedSore: Muscle[] | null = null;
  card.append(
    el("label", "field-label", "How did it feel?"),
    effortPicker(effort, (picked) => {
      effort = picked;
    }),
    foldedSoreField(existingLog?.soreMuscles ?? [], (muscles) => {
      pickedSore = muscles;
    }),
  );

  const actions = el("div", "actionrow");
  actions.append(
    button("btn", "Mark complete", () =>
      saveLog({
        date,
        dayType,
        status: "done",
        effort: effort ?? DEFAULT_EFFORT,
        ...soreness(existingLog, pickedSore),
        reps: finishedReps ?? existingLog?.reps,
      }),
    ),
  );
  if (!existingLog) {
    actions.append(
      button("btn secondary", "Skip today", () =>
        saveLog({ date, dayType, status: "skipped", effort: null, ...soreness(existingLog, pickedSore) }),
      ),
    );
  }
  card.append(actions);
  if (existingLog) card.append(el("p", "sub logged-message", "Logged as skipped today."));
  return card;
}

/**
 * How a completed day felt, saved the moment it changes: Mark complete was the decision, so
 * there's nothing left to confirm. Shows "✓ Saved" and refreshes the history below without
 * redrawing the page, so the user keeps their place.
 */
function completedLogControls(log: SessionLog, isAerobic: boolean): HTMLElement[] {
  // One note beside each part, so the confirmation shows up where the user just tapped.
  const effortNote = el("span", "autosave-note");
  const soreNote = el("p", "autosave-note");
  for (const note of [effortNote, soreNote]) note.setAttribute("role", "status");
  const save = (changes: Partial<SessionLog>, note: HTMLElement): void => {
    recordLog(state, { ...log, ...changes });
    persist();
    effortNote.textContent = "";
    soreNote.textContent = "";
    note.textContent = saveFailed ? "Couldn't save on this browser" : "✓ Saved";
    refreshLedger();
  };

  const effortLabel = el("div", "autosave-label");
  effortLabel.append(el("label", "field-label", "How did it feel?"), effortNote);
  const controls: HTMLElement[] = [
    effortLabel,
    effortPicker(log.effort, (effort) => save({ effort }, effortNote)),
    soreField(log.soreMuscles ?? [], (muscles) => save(soreness(log, muscles), soreNote)),
    soreNote,
    el(
      "p",
      "sub logged-message",
      `✓ ${isAerobic ? "Session logged" : "Completed"} today. Changes to how it felt save automatically.`,
    ),
  ];
  // A timed session's result comes from the timer, so only in-app workouts can be switched to skipped.
  if (!isAerobic) {
    controls.push(
      button("skip-link", "Didn't do it? Mark as skipped", () =>
        saveLog({ ...log, status: "skipped", effort: null, reps: undefined }),
      ),
    );
  }
  return controls;
}

/** Redraws just the history list, after a change that doesn't need the whole page redrawn. */
function refreshLedger(): void {
  document.querySelector(".ledger-section")?.replaceWith(ledgerSection());
}

/**
 * The body figure behind a small "Sore anywhere?" link, for before a workout is marked complete:
 * asking about soreness before exercising is confusing, and the figure is a lot to scroll past.
 * Opens straight away if soreness was already marked.
 */
function foldedSoreField(initial: Muscle[], onChange: (muscles: Muscle[]) => void): HTMLDivElement {
  const holder = el("div", "sore-fold");
  const open = (): void => {
    holder.replaceChildren(soreField(initial, onChange));
  };
  if (initial.length) {
    open();
  } else {
    const opener = button("skip-link sore-open", "Sore anywhere? Tap to mark where", () => {
      open();
      // The link is gone, so keyboard focus moves to the first muscle instead of being lost.
      holder.querySelector<HTMLButtonElement>(".sorepicker-name")?.focus();
    });
    opener.setAttribute("aria-expanded", "false");
    holder.append(opener);
  }
  return holder;
}

/** "Sore anywhere?" with the body figure to tap. */
function soreField(initial: Muscle[], onChange: (muscles: Muscle[]) => void): HTMLDivElement {
  const field = el("div", "sore-field");
  field.append(
    el("label", "field-label", "Sore anywhere?"),
    el("p", "sub sore-hint", "Tap where it hurts, on the body or by name. Tap again to clear."),
    soreMusclePicker(initial, onChange),
  );
  return field;
}

/** The five "how did it feel" buttons, with `initial` selected. */
function effortPicker(initial: Effort | null, onPick: (effort: Effort) => void): HTMLDivElement {
  const row = el("div", "effortrow");
  for (const option of EFFORT_OPTIONS) {
    const effortButton = button(`efbtn${initial === option.value ? " active" : ""}`, option.button, () => {
      onPick(option.value);
      selectOnly(row, effortButton);
    });
    row.append(effortButton);
  }
  return row;
}

function ledgerSection(): HTMLDivElement {
  const section = el("div", "section ledger-section");
  section.append(sectionTitle("History"));
  if (state.logs.length === 0) {
    section.append(el("div", "empty", "Nothing logged yet — today's session is a good place to start."));
    return section;
  }
  const newestFirst = [...state.logs].sort((a, b) => b.date.localeCompare(a.date));
  for (const log of newestFirst.slice(0, LEDGER_DAYS_SHOWN)) section.append(ledgerRow(log));
  return section;
}

function ledgerRow(log: SessionLog): HTMLDivElement {
  const statusClass = {
    done: "status-done",
    skipped: "status-skip",
    unfinished: "status-skip",
    rest: "status-rest",
  }[log.status];
  const row = el("div", `ledgerrow ${statusClass}`);

  const [, month, day] = log.date.split("-").map(Number);
  row.append(el("div", "ledger-date", `${month}/${day}`));

  const details = el("div");
  const typeLine = el("div", "ledger-type");
  typeLine.append(el("span", "status-dot"), dayLabel(log.dayType, state.profile));
  details.append(typeLine);

  const notes = logNotes(log);
  if (notes) details.append(el("div", "ledger-note", notes));
  const reps = repsLine(log);
  if (reps) details.append(el("div", "ledger-note ledger-reps", reps));
  row.append(details);
  return row;
}

/** "Push-ups 10, 7 of 10 · Squats 12, 12 of 12", or "" when no reps were recorded. */
function repsLine(log: SessionLog): string {
  return validReps(log.reps).map(exerciseRepsText).join(" · ");
}

/** How a logged day went, in words: "20 min completed · felt hard · sore". */
function logNotes(log: SessionLog): string {
  const notes: string[] = [];
  const timed = log.minutes === undefined ? "" : `${log.minutes} min `;
  if (log.status === "done") notes.push(`${timed}completed`);
  if (log.status === "unfinished") notes.push(`stopped at ${log.minutes ?? 0} min (unfinished)`);
  if (log.status === "skipped") notes.push("skipped");
  const effortOption = EFFORT_OPTIONS.find((option) => option.value === log.effort);
  if (effortOption) notes.push(effortOption.ledger);
  const soreMuscles = validSoreMuscles(log.soreMuscles);
  if (soreMuscles.length) notes.push(`sore: ${musclesText(soreMuscles)}`);
  else if (log.sore) notes.push("sore");
  return notes.join(" · ");
}

/** Add another plan, or delete this one (after asking). */
function planActions(open: NamedPlan): HTMLDivElement {
  const section = el("div", "section plan-actions");
  section.append(button("btn secondary", "+ Add a new plan", openNewPlanForm));
  section.append(
    confirmingDeleteId === open.id
      ? deletePrompt(open)
      : button("delete-link", "Delete this plan", () => askToDelete(open)),
  );
  return section;
}

render();
