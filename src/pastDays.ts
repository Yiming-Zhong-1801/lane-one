import { validSoreMuscles } from "./bodymap";
import { daysBetween } from "./dates";
import type { DayType, Muscle } from "./exercises";
import { cycleInfo, logForDate, recordLog, type Effort, type PlanState, type SessionLog } from "./plan";

/** What a user can set a past day to. "none" removes the day's log. */
export type PastDayChoice = "done" | "skipped" | "none";

export const DEFAULT_PAST_EFFORT: Effort = 3;

export type PastDay = {
  date: string;
  /** What the day was: the logged workout if there is one, otherwise what the plan has that day. */
  dayType: DayType;
  log: SessionLog | undefined;
  /**
   * The choices offered. Empty for rest days and for swims or runs the timer recorded, whose
   * result comes from the timer. Swims or runs never timed can only be skipped or left unlogged,
   * since a swim only counts when the timer saw it through.
   */
  choices: PastDayChoice[];
};

/** Why a date can't be edited, or null if it can. Today is logged from Today's page. */
export function pastDayProblem(state: PlanState, date: string, today: string): string | null {
  if (!state.plan) return "This plan hasn't been set up yet.";
  if (daysBetween(state.plan.startDate, date) < 0) return "That's before this plan started.";
  const fromToday = daysBetween(today, date);
  if (fromToday > 0) return "That day hasn't happened yet.";
  if (fromToday === 0) return "That's today. Log it from Today's page.";
  return null;
}

export function pastDay(state: PlanState, date: string): PastDay | null {
  if (!state.plan) return null;
  const log = logForDate(state, date);
  const dayType = log?.dayType ?? cycleInfo(state.plan, date).dayType;
  return { date, dayType, log, choices: choicesFor(dayType, log) };
}

function choicesFor(dayType: DayType, log: SessionLog | undefined): PastDayChoice[] {
  if (dayType === "rest") return [];
  if (dayType === "aerobic") {
    const timed = log?.status === "done" || log?.status === "unfinished";
    return timed ? [] : ["skipped", "none"];
  }
  return ["done", "skipped", "none"];
}

/**
 * Sets a past day to done, skipped, or not logged. A day filled in for the first time counts
 * toward the coach's next weekly review, just like logging it on the day. Changing a day the
 * coach already reviewed only changes the history; that week's decision stays.
 * Returns why the change was refused, or null when it was saved.
 */
export function editPastDay(
  state: PlanState,
  date: string,
  today: string,
  choice: PastDayChoice,
  effort: Effort | null,
  pickedSore: Muscle[] | null = null,
): string | null {
  const problem = pastDayProblem(state, date, today);
  if (problem) return problem;
  const day = pastDay(state, date);
  if (!day || !day.choices.includes(choice)) return "That day can't be changed that way.";

  if (choice === "none") {
    removeLog(state, date);
    return null;
  }
  const entry: SessionLog = {
    date,
    dayType: day.dayType,
    status: choice,
    effort: choice === "done" ? (effort ?? DEFAULT_PAST_EFFORT) : null,
    // Soreness is only asked about on done days; a skipped day keeps whatever it had.
    ...soreness(day.log, choice === "done" ? pickedSore : null),
    // A skipped day did no reps, so any recorded earlier must stop counting toward progress and the coach.
    reps: choice === "done" ? day.log?.reps : undefined,
  };
  recordLog(state, entry);
  return null;
}

/** Past days whose soreness can be marked: anything the user did, even a swim stopped early. */
export function canMarkSoreness(day: PastDay): boolean {
  return day.log?.status === "done" || day.log?.status === "unfinished" || day.choices.includes("done");
}

/**
 * Marks where a swim or run the timer recorded left the user sore. Only soreness changes; the
 * timer's result stays. Returns why it was refused, or null when saved.
 */
export function markPastSoreness(
  state: PlanState,
  date: string,
  today: string,
  pickedSore: Muscle[] | null,
): string | null {
  const problem = pastDayProblem(state, date, today);
  if (problem) return problem;
  const log = logForDate(state, date);
  if (!log || (log.status !== "done" && log.status !== "unfinished")) return "Only a day you trained can be marked sore.";
  Object.assign(log, soreness(log, pickedSore));
  return null;
}

/**
 * The soreness to save with a log. `picked` is null when the user didn't touch the body figure,
 * which keeps what was saved before, including a plain "sore" from before areas could be tapped.
 */
export function soreness(existing: SessionLog | undefined, picked: Muscle[] | null): Pick<SessionLog, "sore" | "soreMuscles"> {
  if (picked === null) return { sore: existing?.sore ?? false, soreMuscles: existing?.soreMuscles };
  const muscles = validSoreMuscles(picked);
  return { sore: muscles.length > 0, soreMuscles: muscles };
}

/**
 * Removes a day's log. If the coach hadn't reviewed it yet, it no longer counts toward the
 * next review, so the coach doesn't review a week early.
 */
function removeLog(state: PlanState, date: string): void {
  const index = state.logs.findIndex((log) => log.date === date);
  if (index === -1) return;
  const [removed] = state.logs.splice(index, 1);
  if (removed.dayType === "rest") return;
  // The logs saved since the last review are the last `sessionsSinceReview` training logs.
  const trainingLogsAfter = state.logs.slice(index).filter((log) => log.dayType !== "rest").length;
  if (trainingLogsAfter < state.coach.sessionsSinceReview) state.coach.sessionsSinceReview--;
}
