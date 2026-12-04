import type { AerobicActivity } from "./activities";
import type { AerobicSession } from "./aerobicTimer";
import { daysBetween } from "./dates";
import {
  DAY_TYPE_EXERCISES,
  DAY_TYPE_INTENSITY,
  EXERCISES,
  EXERCISE_ALTERNATIVES,
  GOAL_PATTERNS,
  type DayType,
  type ExerciseId,
  type Goal,
  type Muscle,
} from "./exercises";
import { completedReps, type ExerciseReps } from "./reps";

export const MIN_LEVEL = 1;
export const MAX_LEVEL = 10;
export const START_LEVEL = 3;
export const MIN_DAYS_PER_WEEK = 2;
export const MAX_DAYS_PER_WEEK = 6;

/** Effort ratings from 1 (too easy) to 5 (too hard). */
export type Effort = 1 | 2 | 3 | 4 | 5;

/** activity: the aerobic activity for a balanced or aerobic-only plan. Plans made before it existed have none. */
export type Profile = { goal: Goal; daysPerWeek: number; activity?: AerobicActivity };

export type Plan = {
  startDate: string;
  /** The week the user signed up for, one entry per day. Never changed by the coach. */
  basePattern: DayType[];
  /** A training day temporarily turned into rest after a tough week, or null. */
  extraRestDay: number | null;
  level: number;
  /** Exercises the user swapped out, per workout: original exercise → its replacement. */
  swaps?: Partial<Record<DayType, Partial<Record<ExerciseId, ExerciseId>>>>;
  /** How many steps the coach has eased each exercise's reps below the level's target. */
  repEases?: Partial<Record<ExerciseId, number>>;
  /** Weekly reviews in a row in which each exercise fell well short of its reps. */
  repShortStreaks?: Partial<Record<ExerciseId, number>>;
};

export type SwapResult = { kind: "swapped"; replacement: ExerciseId } | { kind: "keep" };

/** "unfinished": an aerobic session stopped before its target; the day can still be tried again. */
export type SessionLog = {
  date: string;
  dayType: DayType;
  status: "done" | "skipped" | "rest" | "unfinished";
  effort: Effort | null;
  /** Any soreness at all; this is what the coach looks at. True whenever `soreMuscles` has any. */
  sore: boolean;
  /** Where the user felt sore, tapped on the body figure. Logs saved before this existed have none. */
  soreMuscles?: Muscle[];
  /** Minutes timed on an aerobic day. */
  minutes?: number;
  /** Reps really done in each set, when the workout was done in workout mode. */
  reps?: ExerciseReps[];
};

export type PlanState = {
  profile: Profile | null;
  plan: Plan | null;
  logs: SessionLog[];
  /** Training sessions logged since the coach last reviewed a week, and its latest note. */
  coach: { sessionsSinceReview: number; lastNote: string | null };
  /** An aerobic timer that is running right now, if any. */
  aerobicSession?: AerobicSession;
};

export type CycleInfo = { week: number; dayNumber: number; dayType: DayType };

export function freshState(): PlanState {
  return { profile: null, plan: null, logs: [], coach: { sessionsSinceReview: 0, lastNote: null } };
}

/** Spreads the goal's training days as evenly as possible across a 7-day week. */
export function buildPattern(daysPerWeek: number, goal: Goal): DayType[] {
  const pool = GOAL_PATTERNS[goal];
  const pattern: DayType[] = new Array<DayType>(7).fill("rest");
  for (let i = 0; i < daysPerWeek; i++) {
    pattern[Math.round((i * 7) / daysPerWeek)] = pool[i % pool.length];
  }
  return pattern;
}

export function startPlan(state: PlanState, profile: Profile, today: string): void {
  state.profile = profile;
  state.plan = {
    startDate: today,
    basePattern: buildPattern(profile.daysPerWeek, profile.goal),
    extraRestDay: null,
    level: START_LEVEL,
  };
  state.logs = [];
  state.coach = { sessionsSinceReview: 0, lastNote: null };
}

/** This week's schedule: the base pattern with any temporary extra rest day applied. */
export function currentPattern(plan: Plan): DayType[] {
  return plan.basePattern.map((dayType, index) => (index === plan.extraRestDay ? "rest" : dayType));
}

export function cycleInfo(plan: Plan, today: string): CycleInfo {
  const daysSinceStart = daysBetween(plan.startDate, today);
  const dayIndex = ((daysSinceStart % 7) + 7) % 7;
  return {
    week: Math.floor(daysSinceStart / 7) + 1,
    dayNumber: daysSinceStart + 1,
    dayType: currentPattern(plan)[dayIndex],
  };
}

/** A workout's exercises in order, with any swaps the user made in this plan applied. */
export function dayExercises(dayType: DayType, plan?: Plan): ExerciseId[] {
  const daySwaps = plan?.swaps?.[dayType] ?? {};
  return DAY_TYPE_EXERCISES[dayType].map((exerciseId) => daySwaps[exerciseId] ?? exerciseId);
}

/**
 * Replaces an exercise the user dislikes with the next similar one not already in the
 * workout, cycling back to the original after the last alternative. Returns "keep"
 * when nothing similar can stand in for it.
 */
export function swapExercise(plan: Plan, dayType: DayType, shownId: ExerciseId): SwapResult {
  const daySwaps = plan.swaps?.[dayType] ?? {};
  const original = (Object.keys(daySwaps) as ExerciseId[]).find((id) => daySwaps[id] === shownId) ?? shownId;
  const candidates = [...(EXERCISE_ALTERNATIVES[original] ?? []), original];
  const start = candidates.indexOf(shownId) + 1;
  const inWorkout = dayExercises(dayType, plan);
  const replacement = [...candidates.slice(start), ...candidates.slice(0, start)].find(
    (id) => id !== shownId && !inWorkout.includes(id),
  );
  if (!replacement) return { kind: "keep" };

  if (replacement === original) delete daySwaps[original];
  else daySwaps[original] = replacement;
  plan.swaps = { ...plan.swaps, [dayType]: daySwaps };
  return { kind: "swapped", replacement };
}

function setsForLevel(level: number): number {
  if (level >= 9) return 4;
  if (level >= 5) return 3;
  return 2;
}

/** Scales an exercise's base reps or seconds by difficulty level. */
function scaleAmount(base: number, level: number, minimum: number): number {
  return Math.max(minimum, Math.round(base * (0.7 + level * 0.06)));
}

/** What to do for one exercise: how many sets, each of `amount` reps or seconds. */
export type Prescription = { sets: number; measure: "reps" | "time"; amount: number };

/** Each ease step takes about this share of the reps away, and always at least one rep. */
const EASE_SHARE = 0.1;
const MIN_EASED_REPS = 1;

/** A rep target lowered by `steps` ease steps. */
export function easedReps(reps: number, steps: number): number {
  let eased = reps;
  for (let step = 0; step < steps; step++) {
    eased = Math.max(MIN_EASED_REPS, Math.min(eased - 1, Math.round(eased * (1 - EASE_SHARE))));
  }
  return eased;
}

/** What to do for an exercise at a level, with any ease steps the coach gave its reps. */
export function prescription(exerciseId: ExerciseId, level: number, easeSteps = 0): Prescription {
  const exercise = EXERCISES[exerciseId];
  return {
    sets: exercise.category === "warm" ? 1 : setsForLevel(level),
    measure: exercise.measure,
    amount:
      exercise.measure === "reps"
        ? easedReps(scaleAmount(exercise.base, level, 4), easeSteps)
        : scaleAmount(exercise.base, level, 10),
  };
}

/** "9 reps", "26 sec", or "1.3 min". */
export function amountText(measure: Prescription["measure"], amount: number): string {
  if (measure === "reps") return `${amount} reps`;
  return amount >= 60 ? `${Math.round((amount / 60) * 10) / 10} min` : `${amount} sec`;
}

/** Human-readable prescription, such as "2 sets × 9 reps" or "1.3 min". */
export function schemeText(exerciseId: ExerciseId, level: number, easeSteps = 0): string {
  const { sets, measure, amount } = prescription(exerciseId, level, easeSteps);
  const each = amountText(measure, amount);
  return sets > 1 ? `${sets} sets × ${each}` : each;
}

export function logForDate(state: PlanState, date: string): SessionLog | undefined {
  return state.logs.find((log) => log.date === date);
}

/**
 * Saves a day's log, replacing any earlier log for the same date. Only the first
 * log of a training day counts toward the coach's weekly review, so updating a
 * log does not trigger an early review.
 */
export function recordLog(state: PlanState, entry: SessionLog): void {
  const existing = logForDate(state, entry.date);
  if (existing) {
    Object.assign(existing, entry);
    return;
  }
  state.logs.push(entry);
  if (entry.dayType !== "rest") {
    state.coach.sessionsSinceReview++;
    reviewWeekIfDue(state);
  }
}

const TOUGH_WEEK_NOTE =
  "This past week looked tough — low completion, high effort, or soreness came up. I eased the difficulty and added an extra rest day.";
const EASY_WEEK_NOTE =
  "You handled this past week comfortably and finished every session. I turned the difficulty up a notch.";
const STEADY_WEEK_NOTE =
  "Steady week — completion and effort both looked reasonable, so I'm keeping your plan as is.";

/** The most demanding training day in the base pattern (the first one, on ties). */
function hardestDayIndex(pattern: DayType[]): number {
  let hardestIndex = 0;
  pattern.forEach((dayType, index) => {
    if (DAY_TYPE_INTENSITY[dayType] > DAY_TYPE_INTENSITY[pattern[hardestIndex]]) hardestIndex = index;
  });
  return hardestIndex;
}

/** After a week's worth of training sessions, adjusts difficulty and the extra rest day. */
function reviewWeekIfDue(state: PlanState): void {
  const { profile, plan } = state;
  if (!profile || !plan || state.coach.sessionsSinceReview < profile.daysPerWeek) return;

  const recent = state.logs.filter((log) => log.dayType !== "rest").slice(-profile.daysPerWeek);
  const completionRate = recent.filter((log) => log.status === "done").length / recent.length;
  const efforts = recent.flatMap((log) => (log.effort === null ? [] : [log.effort]));
  const averageEffort = efforts.length ? efforts.reduce((sum, effort) => sum + effort, 0) / efforts.length : 3;
  const hardOrSoreCount = recent.filter((log) => (log.effort ?? 0) >= 5 || log.sore).length;

  if (completionRate < 0.5 || averageEffort >= 4.3 || hardOrSoreCount >= 2) {
    plan.level = Math.max(MIN_LEVEL, plan.level - 1);
    plan.extraRestDay = hardestDayIndex(plan.basePattern);
    state.coach.lastNote = TOUGH_WEEK_NOTE;
  } else {
    plan.extraRestDay = null;
    if (completionRate >= 0.9 && averageEffort <= 2.3) {
      plan.level = Math.min(MAX_LEVEL, plan.level + 1);
      state.coach.lastNote = EASY_WEEK_NOTE;
    } else {
      state.coach.lastNote = STEADY_WEEK_NOTE;
    }
  }
  const repNotes = reviewReps(plan, recent);
  if (repNotes.length) state.coach.lastNote = [state.coach.lastNote, ...repNotes].join(" ");
  state.coach.sessionsSinceReview = 0;
}

/** Below this share of its target reps, an exercise counts as falling short that week. */
export const SHORT_SHARE = 0.8;
/** Weekly reviews in a row an exercise must fall short before its reps are eased. */
export const SHORT_REVIEWS_TO_EASE = 2;

/**
 * Eases an exercise one step after it falls short in SHORT_REVIEWS_TO_EASE reviews in a row, and
 * takes an ease back off once a whole week hits the target. One bad week changes nothing, and
 * other exercises keep their targets. Exercises not done this week keep their streaks as they were.
 * Returns the coach's notes about what changed.
 */
function reviewReps(plan: Plan, weekLogs: SessionLog[]): string[] {
  const totals = new Map<ExerciseId, { done: number; target: number }>();
  for (const log of weekLogs) {
    for (const entry of completedReps(log)) {
      const total = totals.get(entry.exerciseId) ?? { done: 0, target: 0 };
      total.done += entry.done.reduce((sum, reps) => sum + reps, 0);
      total.target += entry.target * entry.done.length;
      totals.set(entry.exerciseId, total);
    }
  }

  const notes: string[] = [];
  const eases = { ...plan.repEases };
  const streaks = { ...plan.repShortStreaks };
  for (const [exerciseId, { done, target }] of totals) {
    const name = EXERCISES[exerciseId].name;
    const steps = eases[exerciseId] ?? 0;
    const before = prescription(exerciseId, plan.level, steps).amount;
    if (done < target * SHORT_SHARE) {
      const streak = (streaks[exerciseId] ?? 0) + 1;
      const after = prescription(exerciseId, plan.level, steps + 1).amount;
      if (streak >= SHORT_REVIEWS_TO_EASE && after < before) {
        eases[exerciseId] = steps + 1;
        streaks[exerciseId] = 0;
        notes.push(`${name} kept falling short, so I took it from ${before} to ${after} reps.`);
      } else {
        streaks[exerciseId] = streak;
      }
    } else {
      streaks[exerciseId] = 0;
      if (done >= target && steps > 0) {
        eases[exerciseId] = steps - 1;
        const after = prescription(exerciseId, plan.level, steps - 1).amount;
        notes.push(`You hit every ${name} rep this week, so it's back up to ${after}.`);
      }
    }
  }
  plan.repEases = eases;
  plan.repShortStreaks = streaks;
  return notes;
}

const EASED_BY_USER_NOTE =
  "You asked to take it easier, so I lowered every exercise by one level. Rest up; I'll raise it again after an easy week.";

/**
 * The user's own "Unwell or injured? Ease my plan": one level down for every exercise, right away.
 * Returns why it can't, or null when done.
 */
export function easePlan(state: PlanState): string | null {
  if (!state.plan) return "This plan hasn't been set up yet.";
  if (state.plan.level <= MIN_LEVEL) return "Your plan is already at its easiest level.";
  state.plan.level--;
  state.coach.lastNote = EASED_BY_USER_NOTE;
  return null;
}
