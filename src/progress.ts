import type { AerobicActivity } from "./activities";
import { addDays, daysBetween } from "./dates";
import type { DayType } from "./exercises";
import type { PlanState, SessionLog } from "./plan";

/** The app never asks for body weight, so calories are estimated for an average adult. */
export const ASSUMED_WEIGHT_KG = 70;
/** Energy stored in a gram of body fat. */
const KCAL_PER_GRAM_OF_FAT = 7.7;
/** A medium banana, used to make the calorie total easy to picture. */
export const BANANA_KCAL = 105;
/** How many days the "last four weeks" grid shows. */
export const RECENT_DAYS = 28;

type InAppDay = Exclude<DayType, "aerobic" | "rest">;

/**
 * How hard each in-app workout is (in METs, multiples of resting effort) and about how long it
 * takes with its rests. In-app workouts are not timed, so their length is a typical one.
 */
const WORKOUT_ESTIMATE: Record<InAppDay, { met: number; minutes: number }> = {
  "full-a": { met: 3.5, minutes: 25 },
  "full-b": { met: 3.5, minutes: 25 },
  cardio: { met: 6, minutes: 20 },
  "core-mobility": { met: 3, minutes: 20 },
};

/** Effort of each outdoor activity at an easy, beginner pace, in METs. */
const ACTIVITY_MET: Record<AerobicActivity, number> = {
  swim: 6,
  run: 8,
  cycle: 6.8,
  walk: 4.3,
  hike: 6,
  row: 6,
  elliptical: 5,
  jumprope: 10,
};
/** Used for an aerobic day when the plan has no activity saved. */
const DEFAULT_AEROBIC_MET = 6;

function caloriesFor(met: number, minutes: number): number {
  return (met * 3.5 * ASSUMED_WEIGHT_KG * minutes) / 200;
}

/** Minutes of movement and calories burned in one logged day. Skipped and rest days count nothing. */
export function sessionEffort(log: SessionLog, activity?: AerobicActivity): { minutes: number; calories: number } {
  if (log.dayType === "rest") return { minutes: 0, calories: 0 };
  if (log.dayType === "aerobic") {
    // A stopped-early swim or run still burned energy for the minutes it lasted.
    if (log.status !== "done" && log.status !== "unfinished") return { minutes: 0, calories: 0 };
    const minutes = log.minutes ?? 0;
    const met = activity ? ACTIVITY_MET[activity] : DEFAULT_AEROBIC_MET;
    return { minutes, calories: caloriesFor(met, minutes) };
  }
  if (log.status !== "done") return { minutes: 0, calories: 0 };
  const { met, minutes } = WORKOUT_ESTIMATE[log.dayType];
  return { minutes, calories: caloriesFor(met, minutes) };
}

export type Progress = {
  /** Days with a completed workout. */
  daysTrained: number;
  /** Days since the plan started, counting today. */
  daysSinceStart: number;
  activeMinutes: number;
  calories: number;
  fatGrams: number;
  bananas: number;
  /**
   * Four weeks, oldest first, ending on `gridEnd` (today unless the user looks further back).
   * Days before the plan started are left out, so they are never mistaken for missed days.
   */
  recentDays: { date: string; trained: boolean }[];
  /** The plan started before the first day in `recentDays`, so there are earlier weeks to show. */
  hasEarlierDays: boolean;
};

export function progressFor(state: PlanState, today: string, gridEnd: string = today): Progress {
  const activity = state.profile?.activity;
  let activeMinutes = 0;
  let calories = 0;
  for (const log of state.logs) {
    const effort = sessionEffort(log, activity);
    activeMinutes += effort.minutes;
    calories += effort.calories;
  }
  const trainedDates = new Set(
    state.logs.filter((log) => log.status === "done" && log.dayType !== "rest").map((log) => log.date),
  );

  const daysSinceStart = state.plan ? Math.max(1, daysBetween(state.plan.startDate, today) + 1) : 0;
  const recentDays: Progress["recentDays"] = [];
  const daysThroughGridEnd = state.plan ? Math.max(0, daysBetween(state.plan.startDate, gridEnd) + 1) : 0;
  const shownCount = Math.min(RECENT_DAYS, daysThroughGridEnd);
  for (let back = shownCount - 1; back >= 0; back--) {
    const date = addDays(gridEnd, -back);
    recentDays.push({ date, trained: trainedDates.has(date) });
  }

  return {
    daysTrained: trainedDates.size,
    daysSinceStart,
    activeMinutes: Math.round(activeMinutes),
    calories: Math.round(calories),
    fatGrams: Math.round(calories / KCAL_PER_GRAM_OF_FAT),
    bananas: Math.round((calories / BANANA_KCAL) * 10) / 10,
    recentDays,
    hasEarlierDays: daysThroughGridEnd > RECENT_DAYS,
  };
}
