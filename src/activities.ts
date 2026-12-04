import { DAY_TYPE_LABEL, type DayType, type Goal } from "./exercises";
import { START_LEVEL, type Profile } from "./plan";

/** Longer activities done away from home, such as at a pool or on a trail. Only their time is recorded. */
export type AerobicActivity = "swim" | "run" | "cycle" | "walk" | "hike" | "row" | "elliptical" | "jumprope";

export const ACTIVITY_LABEL: Record<AerobicActivity, string> = {
  swim: "Swim",
  run: "Run",
  cycle: "Cycle",
  walk: "Brisk walk",
  hike: "Hike",
  row: "Rowing",
  elliptical: "Elliptical",
  jumprope: "Jump rope",
};

/**
 * Minutes to keep going without a break at the starting level. Each differs because the user must
 * finish the whole time in one go: 20 minutes of jump rope is far harder than 20 minutes of walking.
 */
const START_MINUTES: Record<AerobicActivity, number> = {
  swim: 20,
  run: 20,
  cycle: 20,
  walk: 30,
  hike: 30,
  row: 20,
  elliptical: 20,
  jumprope: 8,
};

/** Each level above or below the start adds or removes this share of the starting time. */
const SHARE_PER_LEVEL = 0.1;

/** The plan types that include aerobic days, and so ask which activity the user prefers. */
export function goalNeedsActivity(goal: Goal): boolean {
  return goal === "balanced" || goal === "aerobic";
}

/** How many minutes an aerobic day asks for at this level. */
export function aerobicMinutes(activity: AerobicActivity, level: number): number {
  return Math.round(START_MINUTES[activity] * (1 + SHARE_PER_LEVEL * (level - START_LEVEL)));
}

/** A day's name for the user: the chosen activity on an aerobic day ("Swim"), otherwise the usual label. */
export function dayLabel(dayType: DayType, profile: Profile | null): string {
  if (dayType === "aerobic") return profile?.activity ? ACTIVITY_LABEL[profile.activity] : "Aerobic session";
  return DAY_TYPE_LABEL[dayType];
}

/** What a day asks for, in a few words: "Swim · 20 min" on an aerobic day, otherwise just its name. */
export function daySummary(dayType: DayType, profile: Profile | null, level: number): string {
  const label = dayLabel(dayType, profile);
  if (dayType !== "aerobic" || !profile?.activity) return label;
  return `${label} · ${aerobicMinutes(profile.activity, level)} min`;
}
