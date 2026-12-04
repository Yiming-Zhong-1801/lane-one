import { addDays } from "./dates";
import { EXERCISES, type ExerciseId } from "./exercises";
import type { SessionLog } from "./plan";

/** The most reps a single set can record; stops a held "+" from running away. */
export const MAX_REPS_PER_SET = 200;

/** What the user really did in one exercise: reps in each set, against the same target for every set. */
export type ExerciseReps = { exerciseId: ExerciseId; target: number; done: number[] };

/** Keeps a rep count a whole number from 0 to MAX_REPS_PER_SET. */
export function clampReps(reps: number): number {
  if (!Number.isFinite(reps)) return 0;
  return Math.min(MAX_REPS_PER_SET, Math.max(0, Math.round(reps)));
}

/** Adds one set's reps to the workout's record, starting a new entry for a new exercise. */
export function addSet(record: ExerciseReps[], exerciseId: ExerciseId, target: number, done: number): ExerciseReps[] {
  const reps = clampReps(done);
  const existing = record.find((entry) => entry.exerciseId === exerciseId);
  if (!existing) return [...record, { exerciseId, target, done: [reps] }];
  return record.map((entry) => (entry === existing ? { ...entry, done: [...entry.done, reps] } : entry));
}

/** "Push-ups 10, 7 of 10" */
export function exerciseRepsText(entry: ExerciseReps): string {
  return `${EXERCISES[entry.exerciseId].name} ${entry.done.join(", ")} of ${entry.target}`;
}

/**
 * The most recent earlier workout's reps for each exercise, so today's sets can be compared with
 * them. Only days before `today` count, so redoing today's log doesn't compare it with itself.
 */
export function lastTimeReps(logs: SessionLog[], today: string): Map<ExerciseId, ExerciseReps> {
  const lastTime = new Map<ExerciseId, ExerciseReps>();
  const newestFirst = logs.filter((log) => log.date < today).sort((a, b) => b.date.localeCompare(a.date));
  for (const log of newestFirst) {
    for (const entry of completedReps(log)) {
      if (!lastTime.has(entry.exerciseId)) lastTime.set(entry.exerciseId, entry);
    }
  }
  return lastTime;
}

/** "Last time: 7 of 10. Beat it today." for a set that fell short last time; null otherwise. */
export function beatItText(lastTime: ExerciseReps | undefined, set: number): string | null {
  const done = lastTime?.done[set - 1];
  if (lastTime === undefined || done === undefined || done >= lastTime.target) return null;
  return `Last time: ${done} of ${lastTime.target}. Beat it today.`;
}

/**
 * A cheer for doing more than the same set last time: "10! Target hit, up from 7 last time." or,
 * still short of the target, "8, up from 7 last time." Null when there's nothing to cheer.
 */
export function cheerText(lastTime: ExerciseReps | undefined, set: number, target: number, done: number): string | null {
  const before = lastTime?.done[set - 1];
  if (before === undefined || done <= before) return null;
  return done >= target ? `${done}! Target hit, up from ${before} last time.` : `${done}, up from ${before} last time.`;
}

export type WeekReps = { start: string; end: string; done: number; target: number };

/**
 * Reps done and targeted in each of the last `weeks` seven-day stretches, newest first; the first
 * ends today. Each set counts its own target, so 7 of 10 and 10 of 10 make 17 of 20.
 */
export function repsByWeek(logs: SessionLog[], today: string, weeks: number): WeekReps[] {
  return Array.from({ length: weeks }, (_, back) => {
    const end = addDays(today, -7 * back);
    const start = addDays(end, -6);
    let done = 0;
    let target = 0;
    for (const log of logs) {
      if (log.date < start || log.date > end) continue;
      for (const entry of completedReps(log)) {
        done += entry.done.reduce((sum, reps) => sum + reps, 0);
        target += entry.target * entry.done.length;
      }
    }
    return { start, end, done, target };
  });
}

/** Reps done as a whole-number percentage of the target, or null when nothing was recorded. */
export function percentOfTarget(week: WeekReps): number | null {
  return week.target > 0 ? Math.round((week.done / week.target) * 100) : null;
}

/**
 * The reps of a completed day. A day later changed to skipped may still carry reps from before
 * (saved by an older version), and they must not count.
 */
export function completedReps(log: SessionLog): ExerciseReps[] {
  return log.status === "done" ? validReps(log.reps) : [];
}

/** Keeps only well-formed entries, in case saved data was damaged. */
export function validReps(saved: unknown): ExerciseReps[] {
  if (!Array.isArray(saved)) return [];
  return saved.filter(
    (entry): entry is ExerciseReps =>
      typeof entry === "object" &&
      entry !== null &&
      typeof entry.exerciseId === "string" &&
      entry.exerciseId in EXERCISES &&
      Number.isInteger(entry.target) &&
      entry.target > 0 &&
      Array.isArray(entry.done) &&
      entry.done.length > 0 &&
      entry.done.every((reps: unknown) => Number.isInteger(reps) && (reps as number) >= 0),
  );
}
