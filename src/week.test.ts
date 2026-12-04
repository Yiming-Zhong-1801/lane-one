import { describe, expect, it } from "vitest";
import { addDays } from "./dates";
import { cycleInfo, freshState, startPlan, type PlanState } from "./plan";
import { upcomingDays } from "./week";

function planStartedOn(date: string, state: PlanState = freshState()): PlanState {
  startPlan(state, { goal: "balanced", daysPerWeek: 3, activity: "swim" }, date);
  return state;
}

describe("the next 7 days", () => {
  it("lists today and the six days after it, in order, with weekdays", () => {
    const days = upcomingDays(planStartedOn("2026-11-18"), "2026-11-20");

    expect(days.map((day) => day.date)).toEqual([
      "2026-11-20",
      "2026-11-21",
      "2026-11-22",
      "2026-11-23",
      "2026-11-24",
      "2026-11-25",
      "2026-11-26",
    ]);
    expect(days[0].weekday).toBe("Fri");
    expect(days[6].weekday).toBe("Thu");
  });

  it("shows the same workout for today as the Today section", () => {
    const state = planStartedOn("2026-11-18");
    if (!state.plan) throw new Error("startPlan should create a plan");
    for (const today of ["2026-11-18", "2026-11-20", "2026-12-03"]) {
      expect(upcomingDays(state, today)[0].dayType).toBe(cycleInfo(state.plan, today).dayType);
    }
  });

  it("names swim days with their time, and strength and rest days by name", () => {
    const summaries = upcomingDays(planStartedOn("2026-11-18"), "2026-11-18").map((day) => day.summary);

    expect(summaries).toEqual([
      "Full body A",
      "Rest day",
      "Swim · 20 min",
      "Rest day",
      "Rest day",
      "Full body B",
      "Rest day",
    ]);
  });

  it("follows the plan's weekly pattern across month ends", () => {
    const state = planStartedOn("2026-11-28");
    const days = upcomingDays(state, "2026-11-30");
    expect(days[1].date).toBe("2026-12-01");
    expect(days[0].summary).toBe("Swim · 20 min");
  });

  it("shows a day the coach turned into rest as a rest day", () => {
    const state = planStartedOn("2026-11-18");
    if (!state.plan) throw new Error("startPlan should create a plan");
    state.plan.extraRestDay = 2;

    expect(upcomingDays(state, "2026-11-18")[2].summary).toBe("Rest day");
  });

  it("is empty for a plan that hasn't been set up", () => {
    expect(upcomingDays(freshState(), "2026-11-20")).toEqual([]);
  });
});

describe("adding days to a date", () => {
  it("crosses month and year ends", () => {
    expect(addDays("2026-11-30", 1)).toBe("2026-12-01");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });
});
