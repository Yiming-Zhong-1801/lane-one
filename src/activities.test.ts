import { describe, expect, it } from "vitest";
import { aerobicMinutes, daySummary, goalNeedsActivity } from "./activities";
import type { Goal } from "./exercises";
import { MAX_DAYS_PER_WEEK, MIN_DAYS_PER_WEEK, buildPattern, cycleInfo, freshState, startPlan } from "./plan";
import { activePlan, addPlan, emptyBook, removePlan } from "./plans";
import { loadPlanBook, savePlanBook, type KeyValueStorage } from "./storage";

const OLD_GOALS: Goal[] = ["weightloss", "muscle", "endurance", "general"];
const STRENGTH_DAYS = ["full-a", "full-b", "core-mobility"];

function eachDaysPerWeek(check: (daysPerWeek: number) => void): void {
  for (let days = MIN_DAYS_PER_WEEK; days <= MAX_DAYS_PER_WEEK; days++) check(days);
}

function trainingDays(pattern: string[]): string[] {
  return pattern.filter((dayType) => dayType !== "rest");
}

describe("plan types with aerobic days", () => {
  it("mixes strength days and aerobic days in a balanced plan", () => {
    eachDaysPerWeek((days) => {
      const training = trainingDays(buildPattern(days, "balanced"));
      expect(training, `${days} days`).toHaveLength(days);
      expect(training, `${days} days`).toContain("aerobic");
      expect(training.some((dayType) => STRENGTH_DAYS.includes(dayType)), `${days} days`).toBe(true);
    });
  });

  it("makes every training day aerobic in an aerobic-only plan", () => {
    eachDaysPerWeek((days) => {
      expect(trainingDays(buildPattern(days, "aerobic"))).toEqual(new Array(days).fill("aerobic"));
    });
  });

  it("leaves the existing plan types without aerobic days, so home cardio circuits stay", () => {
    for (const goal of OLD_GOALS) {
      eachDaysPerWeek((days) => expect(buildPattern(days, goal), `${goal}, ${days} days`).not.toContain("aerobic"));
    }
  });

  it("asks which activity only for the plan types that have aerobic days", () => {
    expect(goalNeedsActivity("balanced")).toBe(true);
    expect(goalNeedsActivity("aerobic")).toBe(true);
    for (const goal of OLD_GOALS) expect(goalNeedsActivity(goal)).toBe(false);
  });
});

describe("how long an aerobic day asks for", () => {
  it("starts at 20 minutes for a swim and grows with each level", () => {
    expect(aerobicMinutes("swim", 3)).toBe(20);
    expect(aerobicMinutes("swim", 4)).toBe(22);
    expect(aerobicMinutes("swim", 10)).toBe(34);
    expect(aerobicMinutes("swim", 1)).toBe(16);
  });

  it("asks for longer walks and shorter jump rope, since the whole time is done without a break", () => {
    expect(aerobicMinutes("walk", 3)).toBe(30);
    expect(aerobicMinutes("jumprope", 3)).toBe(8);
  });
});

describe("what today says", () => {
  it("shows the activity and its time on an aerobic day of a new swim plan", () => {
    const state = freshState();
    startPlan(state, { goal: "balanced", daysPerWeek: 3, activity: "swim" }, "2026-11-18");
    if (!state.plan) throw new Error("startPlan should create a plan");
    const aerobicDate = ["2026-11-18", "2026-11-19", "2026-11-20", "2026-11-21"].find(
      (date) => state.plan && cycleInfo(state.plan, date).dayType === "aerobic",
    );

    expect(aerobicDate).toBeDefined();
    if (aerobicDate) {
      expect(daySummary(cycleInfo(state.plan, aerobicDate).dayType, state.profile, state.plan.level)).toBe(
        "Swim · 20 min",
      );
    }
  });

  it("names strength days as before", () => {
    expect(daySummary("full-a", { goal: "balanced", daysPerWeek: 3, activity: "swim" }, 3)).toBe("Full body A");
    expect(daySummary("cardio", { goal: "general", daysPerWeek: 3 }, 3)).toBe("Cardio circuit");
  });
});

describe("deleting a plan with aerobic days", () => {
  it("leaves no swim days behind in the other plans, even if deleted on a non-swim day", () => {
    const book = emptyBook();
    const strength = freshState();
    startPlan(strength, { goal: "general", daysPerWeek: 3 }, "2026-11-18");
    addPlan(book, "Morning runs", strength);
    const swim = freshState();
    startPlan(swim, { goal: "balanced", daysPerWeek: 3, activity: "swim" }, "2026-11-18");
    const swimPlan = addPlan(book, "Pool plan", swim);
    if (!swim.plan) throw new Error("startPlan should create a plan");
    expect(cycleInfo(swim.plan, "2026-11-19").dayType).not.toBe("aerobic");

    removePlan(book, swimPlan.id);

    const dates = ["2026-11-19", "2026-11-20", "2026-11-21", "2026-11-22", "2026-11-23", "2026-11-24", "2026-11-25"];
    for (const entry of book.plans) {
      for (const date of dates) {
        if (entry.state.plan) expect(cycleInfo(entry.state.plan, date).dayType, `${entry.name} on ${date}`).not.toBe("aerobic");
      }
    }
  });
});

describe("saving a plan with an activity", () => {
  it("still knows the activity after the app is reopened", () => {
    const saved = new Map<string, string>();
    const storage: KeyValueStorage = {
      getItem: (key) => saved.get(key) ?? null,
      setItem: (key, value) => void saved.set(key, value),
    };
    const state = freshState();
    startPlan(state, { goal: "aerobic", daysPerWeek: 4, activity: "cycle" }, "2026-11-18");
    const book = emptyBook();
    addPlan(book, "Bike days", state);
    savePlanBook(storage, book);

    expect(activePlan(loadPlanBook(storage))?.state.profile?.activity).toBe("cycle");
  });
});
