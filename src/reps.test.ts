import { describe, expect, it } from "vitest";
import type { SessionLog } from "./plan";
import {
  MAX_REPS_PER_SET,
  addSet,
  beatItText,
  cheerText,
  clampReps,
  exerciseRepsText,
  lastTimeReps,
  percentOfTarget,
  repsByWeek,
  validReps,
  type ExerciseReps,
} from "./reps";

describe("a workout's rep record", () => {
  it("keeps each set of an exercise together, in order", () => {
    let record = addSet([], "inclinepush", 10, 10);
    record = addSet(record, "inclinepush", 10, 7);
    record = addSet(record, "squat", 12, 12);

    expect(record).toEqual([
      { exerciseId: "inclinepush", target: 10, done: [10, 7] },
      { exerciseId: "squat", target: 12, done: [12] },
    ]);
  });

  it("reads like the history line", () => {
    expect(exerciseRepsText({ exerciseId: "inclinepush", target: 10, done: [10, 7] })).toBe("Incline push-up 10, 7 of 10");
  });

  it("keeps rep counts whole and in range", () => {
    expect(clampReps(-3)).toBe(0);
    expect(clampReps(7.6)).toBe(8);
    expect(clampReps(10_000)).toBe(MAX_REPS_PER_SET);
    expect(clampReps(Number.NaN)).toBe(0);
  });

  it("has nothing to compare with when no earlier workout recorded reps", () => {
    expect(lastTimeReps([log("2026-11-20", undefined)], "2026-11-29").size).toBe(0);
  });

  it("drops damaged saved entries", () => {
    expect(
      validReps([
        { exerciseId: "inclinepush", target: 10, done: [10, 7] },
        { exerciseId: "not-an-exercise", target: 10, done: [10] },
        { exerciseId: "squat", target: 12, done: [] },
        { exerciseId: "squat", target: 12, done: [-1] },
        null,
      ]),
    ).toEqual([{ exerciseId: "inclinepush", target: 10, done: [10, 7] }]);
    expect(validReps(undefined)).toEqual([]);
  });
});

function log(date: string, reps: ExerciseReps[] | undefined): SessionLog {
  return { date, dayType: "full-a", status: "done", effort: 3, sore: false, reps };
}
const pushups = (target: number, ...done: number[]): ExerciseReps => ({ exerciseId: "inclinepush", target, done });

describe("beating last time", () => {
  it("compares with the most recent earlier workout that had the exercise", () => {
    const logs = [
      log("2026-11-20", [pushups(10, 10, 10)]),
      log("2026-11-25", [pushups(10, 10, 7)]),
      log("2026-11-27", [{ exerciseId: "squat", target: 12, done: [12] }]),
    ];
    expect(lastTimeReps(logs, "2026-11-29").get("inclinepush")?.done).toEqual([10, 7]);
  });

  it("never compares today with itself", () => {
    const logs = [log("2026-11-25", [pushups(10, 6)]), log("2026-11-29", [pushups(10, 9)])];
    expect(lastTimeReps(logs, "2026-11-29").get("inclinepush")?.done).toEqual([6]);
  });

  it("asks to beat a set that fell short, and says nothing about one that hit the target", () => {
    const lastTime = pushups(10, 10, 7);
    expect(beatItText(lastTime, 1)).toBeNull();
    expect(beatItText(lastTime, 2)).toBe("Last time: 7 of 10. Beat it today.");
    expect(beatItText(undefined, 1)).toBeNull();
  });

  it("cheers hitting the target, and any improvement short of it", () => {
    const lastTime = pushups(10, 10, 7);
    expect(cheerText(lastTime, 2, 10, 10)).toBe("10! Target hit, up from 7 last time.");
    expect(cheerText(lastTime, 2, 10, 8)).toBe("8, up from 7 last time.");
    expect(cheerText(lastTime, 2, 10, 7)).toBeNull();
    expect(cheerText(lastTime, 2, 10, 5)).toBeNull();
    expect(cheerText(undefined, 1, 10, 10)).toBeNull();
  });
});

describe("reps against target by week", () => {
  it("adds up every set in each 7-day stretch, newest first", () => {
    const logs = [
      log("2026-11-29", [pushups(10, 10, 7)]),
      log("2026-11-23", [pushups(10, 10, 10), { exerciseId: "squat", target: 12, done: [12, 12] }]),
      log("2026-11-22", [pushups(10, 5)]),
    ];
    const weeks = repsByWeek(logs, "2026-11-29", 3);

    expect(weeks.map((week) => [week.start, week.end])).toEqual([
      ["2026-11-23", "2026-11-29"],
      ["2026-11-16", "2026-11-22"],
      ["2026-11-09", "2026-11-15"],
    ]);
    expect(weeks[0]).toMatchObject({ done: 61, target: 64 });
    expect(percentOfTarget(weeks[0])).toBe(95);
    expect(percentOfTarget(weeks[1])).toBe(50);
    expect(percentOfTarget(weeks[2])).toBeNull();
  });
});
