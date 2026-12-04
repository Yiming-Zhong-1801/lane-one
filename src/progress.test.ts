import { describe, expect, it } from "vitest";
import { freshState, startPlan, type PlanState, type SessionLog } from "./plan";
import { RECENT_DAYS, progressFor, sessionEffort } from "./progress";

function planWithLogs(logs: SessionLog[], activity?: "swim"): PlanState {
  const state = freshState();
  startPlan(state, { goal: activity ? "balanced" : "general", daysPerWeek: 3, activity }, "2026-11-01");
  state.logs = logs;
  return state;
}

const done = (date: string, dayType: SessionLog["dayType"], minutes?: number): SessionLog => ({
  date,
  dayType,
  status: "done",
  effort: 3,
  sore: false,
  minutes,
});

describe("progressFor", () => {
  it("shows zeros, not errors, before anything is logged", () => {
    const progress = progressFor(planWithLogs([]), "2026-11-01");
    expect(progress).toMatchObject({ daysTrained: 0, daysSinceStart: 1, activeMinutes: 0, calories: 0 });
    expect(progress.recentDays).toEqual([{ date: "2026-11-01", trained: false }]);
  });

  it("leaves days before the plan started out of the grid, so they don't look like missed days", () => {
    const twoWeeksIn = progressFor(planWithLogs([]), "2026-11-14");
    expect(twoWeeksIn.recentDays).toHaveLength(14);
    expect(twoWeeksIn.recentDays[0].date).toBe("2026-11-01");

    const twoMonthsIn = progressFor(planWithLogs([]), "2026-12-31");
    expect(twoMonthsIn.recentDays).toHaveLength(RECENT_DAYS);
    expect(twoMonthsIn.recentDays.at(-1)?.date).toBe("2026-12-31");
  });

  it("counts only finished workouts as days trained, not rest or skipped days", () => {
    const logs: SessionLog[] = [
      done("2026-11-01", "full-a"),
      { ...done("2026-11-02", "rest"), status: "rest", effort: null },
      { ...done("2026-11-03", "full-b"), status: "skipped" },
      done("2026-11-04", "cardio"),
    ];
    const progress = progressFor(planWithLogs(logs), "2026-11-10");
    expect(progress.daysTrained).toBe(2);
    expect(progress.daysSinceStart).toBe(10);
    expect(progress.recentDays.filter((day) => day.trained).map((day) => day.date)).toEqual([
      "2026-11-01",
      "2026-11-04",
    ]);
  });

  it("estimates more calories for a longer swim, and turns them into fat and bananas", () => {
    const short = progressFor(planWithLogs([done("2026-11-01", "aerobic", 20)], "swim"), "2026-11-01");
    const long = progressFor(planWithLogs([done("2026-11-01", "aerobic", 40)], "swim"), "2026-11-01");
    expect(short.calories).toBeGreaterThan(0);
    expect(long.calories).toBeCloseTo(short.calories * 2, -1);
    expect(long.activeMinutes).toBe(40);
    expect(long.fatGrams).toBe(Math.round(long.calories / 7.7));
    expect(long.bananas).toBeCloseTo(long.calories / 105, 1);
  });
});

describe("sessionEffort", () => {
  it("still counts the minutes of a swim stopped early", () => {
    const stopped: SessionLog = { ...done("2026-11-01", "aerobic", 12), status: "unfinished" };
    expect(sessionEffort(stopped, "swim").minutes).toBe(12);
  });

  it("counts nothing for a skipped in-app workout", () => {
    expect(sessionEffort({ ...done("2026-11-01", "full-a"), status: "skipped" })).toEqual({ minutes: 0, calories: 0 });
  });
});
