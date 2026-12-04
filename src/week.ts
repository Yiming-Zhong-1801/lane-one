import { daySummary } from "./activities";
import { addDays } from "./dates";
import type { DayType } from "./exercises";
import { cycleInfo, type PlanState } from "./plan";

export const DAYS_AHEAD = 7;
const WEEKDAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export type UpcomingDay = { date: string; weekday: string; dayType: DayType; summary: string };

/**
 * Today and the six days after it, each with what the plan has on that day. Uses the same
 * schedule as Today (including any extra rest day the coach added), so the two always agree.
 */
export function upcomingDays(state: PlanState, today: string): UpcomingDay[] {
  const { plan, profile } = state;
  if (!plan) return [];
  return Array.from({ length: DAYS_AHEAD }, (_, offset) => {
    const date = addDays(today, offset);
    const { dayType } = cycleInfo(plan, date);
    return {
      date,
      weekday: WEEKDAY_NAMES[new Date(`${date}T00:00:00`).getDay()],
      dayType,
      summary: daySummary(dayType, profile, plan.level),
    };
  });
}
