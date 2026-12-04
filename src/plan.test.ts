import { describe, expect, it } from "vitest";
import {
  MAX_DAYS_PER_WEEK,
  MIN_DAYS_PER_WEEK,
  buildPattern,
  currentPattern,
  cycleInfo,
  freshState,
  recordLog,
  schemeText,
  startPlan,
  type Effort,
  type PlanState,
  type SessionLog,
} from "./plan";

const START_DATE = "2026-11-02";

/** A new plan with two training days a week, so a coach review happens every two sessions. */
function twoDayPlan(): PlanState {
  const state = freshState();
  startPlan(state, { goal: "general", daysPerWeek: 2 }, START_DATE);
  return state;
}

function session(date: string, status: "done" | "skipped", effort: Effort | null = 3): SessionLog {
  return { date, dayType: "full-a", status, effort, sore: false };
}

function restDayCount(state: PlanState): number {
  if (!state.plan) throw new Error("expected a plan");
  return currentPattern(state.plan).filter((dayType) => dayType === "rest").length;
}

describe("buildPattern", () => {
  it("schedules exactly the requested number of training days, starting on day one", () => {
    for (let days = MIN_DAYS_PER_WEEK; days <= MAX_DAYS_PER_WEEK; days++) {
      const pattern = buildPattern(days, "general");
      expect(pattern).toHaveLength(7);
      expect(pattern.filter((dayType) => dayType !== "rest")).toHaveLength(days);
      expect(pattern[0]).not.toBe("rest");
    }
  });
});

describe("cycleInfo", () => {
  it("reports the week and day number counted from the plan's start", () => {
    const state = twoDayPlan();
    if (!state.plan) throw new Error("expected a plan");
    expect(cycleInfo(state.plan, "2026-11-10")).toMatchObject({ week: 2, dayNumber: 9 });
  });
});

describe("schemeText", () => {
  it("matches the prototype's prescriptions at the starting level", () => {
    expect(schemeText("squat", 3)).toBe("2 sets × 9 reps");
    expect(schemeText("warmup", 3)).toBe("53 sec");
    expect(schemeText("cooldown", 3)).toBe("1.3 min");
  });
});

describe("weekly coach review", () => {
  it("raises the level after a week that felt too easy", () => {
    const state = twoDayPlan();
    recordLog(state, session("2026-11-02", "done", 1));
    recordLog(state, session("2026-11-05", "done", 1));
    expect(state.plan?.level).toBe(4);
  });

  it("does not count updating today's log as an extra session", () => {
    const state = twoDayPlan();
    recordLog(state, session("2026-11-02", "done", 3));
    recordLog(state, session("2026-11-02", "done", 1));

    expect(state.logs).toHaveLength(1);
    expect(state.coach.sessionsSinceReview).toBe(1);
    expect(state.coach.lastNote).toBeNull();
  });

  it("gives back the extra rest day once a tough week is followed by a normal one", () => {
    const state = twoDayPlan();
    const normalRestDays = restDayCount(state);

    recordLog(state, session("2026-11-02", "skipped"));
    recordLog(state, session("2026-11-05", "skipped"));
    expect(restDayCount(state)).toBe(normalRestDays + 1);

    recordLog(state, session("2026-11-09", "done", 3));
    recordLog(state, session("2026-11-12", "done", 3));
    expect(restDayCount(state)).toBe(normalRestDays);
  });

  it("never adds more than one extra rest day, however many tough weeks in a row", () => {
    const state = twoDayPlan();
    const normalRestDays = restDayCount(state);
    for (const date of ["2026-11-02", "2026-11-05", "2026-11-09", "2026-11-12", "2026-11-16", "2026-11-19"]) {
      recordLog(state, session(date, "skipped"));
    }
    expect(restDayCount(state)).toBe(normalRestDays + 1);
  });
});
