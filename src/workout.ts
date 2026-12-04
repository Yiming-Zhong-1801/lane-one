import type { DayType, ExerciseId } from "./exercises";
import { dayExercises, prescription, type Plan } from "./plan";

export const REST_SECONDS = 30;

export type ExerciseStep = {
  kind: "exercise";
  exerciseId: ExerciseId;
  /** Position of this exercise in today's list, counting from 1. */
  exerciseNumber: number;
  set: number;
  totalSets: number;
  measure: "reps" | "time";
  /** Reps, or seconds for timed exercises. */
  amount: number;
};

export type RestStep = { kind: "rest"; seconds: number; next: ExerciseStep };

export type WorkoutStep = ExerciseStep | RestStep;

/** The workout for one day of the user's plan, using any exercises they swapped in. */
export function planWorkout(plan: Plan, dayType: DayType): { steps: WorkoutStep[]; exerciseCount: number } {
  const exerciseIds = dayExercises(dayType, plan);
  return { steps: buildWorkoutSteps(exerciseIds, plan.level, plan.repEases), exerciseCount: exerciseIds.length };
}

/**
 * Today's session as an ordered list of sets, with a rest between sets of the same exercise.
 * `repEases` holds any steps the coach eased an exercise's reps by.
 */
export function buildWorkoutSteps(
  exerciseIds: ExerciseId[],
  level: number,
  repEases: Partial<Record<ExerciseId, number>> = {},
): WorkoutStep[] {
  const steps: WorkoutStep[] = [];
  exerciseIds.forEach((exerciseId, index) => {
    const { sets, measure, amount } = prescription(exerciseId, level, repEases[exerciseId] ?? 0);
    for (let set = 1; set <= sets; set++) {
      const step: ExerciseStep = {
        kind: "exercise",
        exerciseId,
        exerciseNumber: index + 1,
        set,
        totalSets: sets,
        measure,
        amount,
      };
      if (set > 1) steps.push({ kind: "rest", seconds: REST_SECONDS, next: step });
      steps.push(step);
    }
  });
  return steps;
}

export type OutlineItem = {
  exerciseId: ExerciseId;
  sets: number;
  measure: ExerciseStep["measure"];
  amount: number;
  status: "done" | "current" | "upcoming";
};

/** The step's exercise: a rest belongs to the exercise whose next set follows it. */
function stepExercise(step: WorkoutStep): ExerciseStep {
  return step.kind === "rest" ? step.next : step;
}

/**
 * Every exercise in the workout, once each, marked done, current or upcoming relative to
 * the step at `index`, so the user can see the whole session without leaving it.
 */
export function workoutOutline(steps: WorkoutStep[], index: number): OutlineItem[] {
  const currentNumber = stepExercise(steps[index]).exerciseNumber;
  const items: OutlineItem[] = [];
  for (const step of steps) {
    if (step.kind !== "exercise" || step.set !== 1) continue;
    const status =
      step.exerciseNumber < currentNumber ? "done" : step.exerciseNumber === currentNumber ? "current" : "upcoming";
    items.push({ exerciseId: step.exerciseId, sets: step.totalSets, measure: step.measure, amount: step.amount, status });
  }
  return items;
}

/** The exercise after the current one, or null when the current one is the last. */
export function nextExerciseId(steps: WorkoutStep[], index: number): ExerciseId | null {
  return workoutOutline(steps, index).find((item) => item.status === "upcoming")?.exerciseId ?? null;
}

/** Formats a countdown as m:ss, such as "0:26" or "1:19". */
export function clockText(seconds: number): string {
  const whole = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}
