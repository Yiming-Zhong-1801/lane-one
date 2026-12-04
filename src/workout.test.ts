import { describe, expect, it } from "vitest";
import { dayExercises, freshState, prescription, startPlan, swapExercise } from "./plan";
import { REST_SECONDS, buildWorkoutSteps, clockText, nextExerciseId, planWorkout, workoutOutline } from "./workout";

describe("buildWorkoutSteps", () => {
  const steps = buildWorkoutSteps(dayExercises("full-a"), 3);

  it("walks through every exercise in today's order, with each set at the planned amount", () => {
    const sets = steps.flatMap((step) => (step.kind === "exercise" ? [step] : []));
    expect(sets.map((step) => step.exerciseId)).toEqual([
      "warmup",
      "squat",
      "squat",
      "inclinepush",
      "inclinepush",
      "glutebridge",
      "glutebridge",
      "plank",
      "plank",
      "birddog",
      "birddog",
      "cooldown",
    ]);
    const squat = prescription("squat", 3);
    expect(sets[1]).toMatchObject({ set: 1, totalSets: squat.sets, measure: "reps", amount: squat.amount });
  });

  it("rests only between sets of the same exercise", () => {
    steps.forEach((step, index) => {
      if (step.kind !== "rest") return;
      const before = steps[index - 1];
      expect(before.kind).toBe("exercise");
      expect(step.seconds).toBe(REST_SECONDS);
      expect(before.kind === "exercise" && before.exerciseId).toBe(step.next.exerciseId);
      expect(steps[index + 1]).toBe(step.next);
    });
    expect(steps[0].kind).toBe("exercise");
    expect(steps.at(-1)?.kind).toBe("exercise");
  });

  it("is empty on a rest day", () => {
    expect(buildWorkoutSteps(dayExercises("rest"), 3)).toEqual([]);
  });
});

describe("planWorkout", () => {
  it("guides the user through the exercise they swapped in, not the one they swapped out", () => {
    const state = freshState();
    startPlan(state, { goal: "general", daysPerWeek: 3 }, "2026-11-03");
    if (!state.plan) throw new Error("startPlan should create a plan");
    const swap = swapExercise(state.plan, "full-a", "squat");
    if (swap.kind !== "swapped") throw new Error("squat should be swappable");

    const { steps, exerciseCount } = planWorkout(state.plan, "full-a");
    const exerciseIds = steps.flatMap((step) => (step.kind === "exercise" ? [step.exerciseId] : []));

    expect(exerciseIds).toContain(swap.replacement);
    expect(exerciseIds).not.toContain("squat");
    expect(exerciseCount).toBe(dayExercises("full-a").length);
  });
});

describe("workoutOutline and nextExerciseId", () => {
  const steps = buildWorkoutSteps(dayExercises("full-a"), 3);
  const order = ["warmup", "squat", "inclinepush", "glutebridge", "plank", "birddog", "cooldown"];
  const firstPushUpRest = steps.findIndex((step) => step.kind === "rest" && step.next.exerciseId === "inclinepush");

  it("lists every exercise once, in order, with its sets and amount", () => {
    const outline = workoutOutline(steps, 0);
    expect(outline.map((item) => item.exerciseId)).toEqual(order);
    const squat = prescription("squat", 3);
    expect(outline[1]).toMatchObject({ sets: squat.sets, measure: "reps", amount: squat.amount });
  });

  it("marks exercises before the current one done, and a rest as part of the exercise it sits in", () => {
    const statuses = workoutOutline(steps, firstPushUpRest).map((item) => item.status);
    expect(statuses).toEqual(["done", "done", "current", "upcoming", "upcoming", "upcoming", "upcoming"]);
  });

  it("names the next different exercise, and nothing on the last one", () => {
    expect(nextExerciseId(steps, 0)).toBe("squat");
    expect(nextExerciseId(steps, firstPushUpRest)).toBe("glutebridge");
    expect(nextExerciseId(steps, steps.length - 1)).toBeNull();
  });
});

describe("clockText", () => {
  it("shows a countdown as minutes and seconds, never below zero", () => {
    expect(clockText(26)).toBe("0:26");
    expect(clockText(79)).toBe("1:19");
    expect(clockText(4.2)).toBe("0:05");
    expect(clockText(-1)).toBe("0:00");
  });
});
