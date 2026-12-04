import { describe, expect, it } from "vitest";
import { DAY_TYPE_EXERCISES, EXERCISES, type DayType, type ExerciseId } from "./exercises";
import { dayExercises, freshState, startPlan, swapExercise, type Plan } from "./plan";
import { activePlan, addPlan, emptyBook } from "./plans";
import { loadPlanBook, savePlanBook, type KeyValueStorage } from "./storage";

function newPlan(): Plan {
  const state = freshState();
  startPlan(state, { goal: "general", daysPerWeek: 3 }, "2026-11-03");
  if (!state.plan) throw new Error("startPlan should create a plan");
  return state.plan;
}

function memoryStorage(): KeyValueStorage {
  const saved = new Map<string, string>();
  return { getItem: (key) => saved.get(key) ?? null, setItem: (key, value) => void saved.set(key, value) };
}

describe("swapping a disliked exercise", () => {
  it("replaces it, in the same spot, with a similar exercise that works the same kind of muscle", () => {
    const plan = newPlan();
    const result = swapExercise(plan, "full-a", "squat");

    expect(result.kind).toBe("swapped");
    const exercises = dayExercises("full-a", plan);
    expect(exercises).not.toContain("squat");
    const replacement = exercises[DAY_TYPE_EXERCISES["full-a"].indexOf("squat")];
    expect(EXERCISES[replacement].category).toBe(EXERCISES.squat.category);
    expect(exercises).toHaveLength(DAY_TYPE_EXERCISES["full-a"].length);
  });

  it("offers a different option when the replacement is swapped again", () => {
    const plan = newPlan();
    const first = swapExercise(plan, "full-a", "squat");
    if (first.kind !== "swapped") throw new Error("squat should be swappable");
    const second = swapExercise(plan, "full-a", first.replacement);

    expect(second.kind).toBe("swapped");
    if (second.kind === "swapped") expect(second.replacement).not.toBe(first.replacement);
  });

  it("tells the user to try their best when an exercise has no good substitute", () => {
    const plan = newPlan();
    const result = swapExercise(plan, "full-a", "inclinepush");

    expect(result.kind).toBe("keep");
    expect(dayExercises("full-a", plan)).toEqual(DAY_TYPE_EXERCISES["full-a"]);
  });

  it("never puts the same exercise twice in one workout", () => {
    for (const dayType of Object.keys(DAY_TYPE_EXERCISES) as DayType[]) {
      for (const exerciseId of DAY_TYPE_EXERCISES[dayType]) {
        const plan = newPlan();
        swapExercise(plan, dayType, exerciseId);
        const exercises = dayExercises(dayType, plan);
        expect(new Set<ExerciseId>(exercises).size, `${dayType} / ${exerciseId}`).toBe(exercises.length);
      }
    }
  });

  it("only changes the workout it was swapped in", () => {
    const plan = newPlan();
    swapExercise(plan, "full-a", "plank");

    expect(dayExercises("full-a", plan)).not.toContain("plank");
    expect(dayExercises("core-mobility", plan)).toContain("plank");
  });

  it("keeps the swap after the page is reopened", () => {
    const state = freshState();
    startPlan(state, { goal: "general", daysPerWeek: 3 }, "2026-11-03");
    if (!state.plan) throw new Error("startPlan should create a plan");
    swapExercise(state.plan, "full-a", "squat");
    const storage = memoryStorage();
    const book = emptyBook();
    addPlan(book, "Strength", state);
    savePlanBook(storage, book);

    const reopened = activePlan(loadPlanBook(storage))?.state.plan;
    expect(reopened && dayExercises("full-a", reopened)).not.toContain("squat");
  });
});
