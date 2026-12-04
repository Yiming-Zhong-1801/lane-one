import { describe, expect, it } from "vitest";
import {
  MIN_LEVEL,
  easePlan,
  easedReps,
  freshState,
  prescription,
  recordLog,
  startPlan,
  type PlanState,
} from "./plan";
import type { ExerciseReps } from "./reps";
import { buildWorkoutSteps } from "./workout";

/** A 3-day general plan from Nov 2: training days fall on days 1, 3 and 6 of each week. */
const WEEKS = [
  ["2026-11-02", "2026-11-04", "2026-11-07"],
  ["2026-11-09", "2026-11-11", "2026-11-14"],
  ["2026-11-16", "2026-11-18", "2026-11-21"],
  ["2026-11-23", "2026-11-25", "2026-11-28"],
];

function newPlan(): PlanState {
  const state = freshState();
  startPlan(state, { goal: "general", daysPerWeek: 3 }, WEEKS[0][0]);
  return state;
}

/** Today's targets for push-ups and squats in this plan, with any ease applied. */
function targets(state: PlanState) {
  const plan = state.plan;
  if (!plan) throw new Error("plan should exist");
  const target = (id: "inclinepush" | "squat") => prescription(id, plan.level, plan.repEases?.[id] ?? 0).amount;
  return { pushups: target("inclinepush"), squats: target("squat") };
}

/**
 * Logs a week of three finished, "just right" workouts (so the level itself stays put), with
 * push-ups done at `pushupShare` of their target (or left out when null) and squats always hit.
 */
function logWeek(state: PlanState, week: number, pushupShare: number | null): void {
  for (const date of WEEKS[week]) {
    const { pushups, squats } = targets(state);
    const reps: ExerciseReps[] = [{ exerciseId: "squat", target: squats, done: [squats, squats] }];
    if (pushupShare !== null) {
      const done = Math.round(pushups * pushupShare);
      reps.push({ exerciseId: "inclinepush", target: pushups, done: [done, done] });
    }
    recordLog(state, { date, dayType: "full-a", status: "done", effort: 3, sore: false, reps });
  }
}

describe("the coach and repeated shortfalls", () => {
  it("changes nothing after one week of falling short", () => {
    const state = newPlan();
    const before = targets(state);
    logWeek(state, 0, 0.5);

    expect(targets(state)).toEqual(before);
    expect(state.coach.lastNote).not.toMatch(/falling short/);
  });

  it("eases only the exercise that fell short two weeks running", () => {
    const state = newPlan();
    const before = targets(state);
    logWeek(state, 0, 0.6);
    logWeek(state, 1, 0.6);

    const after = targets(state);
    expect(after.pushups).toBe(before.pushups - 1);
    expect(after.squats).toBe(before.squats);
    expect(state.plan?.level).toBe(3);
    expect(state.coach.lastNote).toContain(
      `Incline push-up kept falling short, so I took it from ${before.pushups} to ${after.pushups} reps.`,
    );
  });

  it("uses the eased target in workout mode", () => {
    const state = newPlan();
    logWeek(state, 0, 0.6);
    logWeek(state, 1, 0.6);
    if (!state.plan) throw new Error("plan should exist");

    const steps = buildWorkoutSteps(["inclinepush"], state.plan.level, state.plan.repEases);
    expect(steps[0]).toMatchObject({ kind: "exercise", amount: targets(state).pushups });
  });

  it("starts counting again after a week that wasn't short", () => {
    const state = newPlan();
    const before = targets(state);
    logWeek(state, 0, 0.6);
    logWeek(state, 1, 0.9);
    logWeek(state, 2, 0.6);
    expect(targets(state).pushups).toBe(before.pushups);
  });

  it("keeps counting across a week without that exercise", () => {
    const state = newPlan();
    const before = targets(state);
    logWeek(state, 0, 0.6);
    logWeek(state, 1, null);
    logWeek(state, 2, 0.6);
    expect(targets(state).pushups).toBe(before.pushups - 1);
  });

  it("takes the ease back off after a full week at the eased target", () => {
    const state = newPlan();
    const before = targets(state);
    logWeek(state, 0, 0.6);
    logWeek(state, 1, 0.6);
    logWeek(state, 2, 1);

    expect(targets(state).pushups).toBe(before.pushups);
    expect(state.coach.lastNote).toContain(`You hit every Incline push-up rep this week, so it's back up to ${before.pushups}.`);
  });
});

describe("easing a rep target", () => {
  it("takes about a tenth off per step, always at least one rep, never below one", () => {
    expect(easedReps(10, 1)).toBe(9);
    expect(easedReps(10, 2)).toBe(8);
    expect(easedReps(20, 1)).toBe(18);
    expect(easedReps(4, 1)).toBe(3);
    expect(easedReps(1, 3)).toBe(1);
    expect(easedReps(10, 0)).toBe(10);
  });
});

describe("easing the whole plan when unwell", () => {
  it("lowers every exercise by one level and says so", () => {
    const state = newPlan();
    const before = targets(state);
    expect(easePlan(state)).toBeNull();

    expect(state.plan?.level).toBe(2);
    expect(targets(state).squats).toBeLessThan(before.squats);
    expect(state.coach.lastNote).toMatch(/You asked to take it easier/);
  });

  it("can't go below the easiest level", () => {
    const state = newPlan();
    if (!state.plan) throw new Error("plan should exist");
    state.plan.level = MIN_LEVEL;
    expect(easePlan(state)).toMatch(/already at its easiest/);
    expect(state.plan.level).toBe(MIN_LEVEL);
  });
});
