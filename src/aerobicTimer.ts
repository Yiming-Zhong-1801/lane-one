import { aerobicMinutes } from "./activities";
import { recordLog, type PlanState, type SessionLog } from "./plan";

/** A running aerobic timer, saved with its plan so it survives the screen locking or the page reloading. */
export type AerobicSession = { date: string; startedAt: number };

/** The target in seconds for today's aerobic day, or null if the plan has no activity. */
export function targetSeconds(state: PlanState): number | null {
  const activity = state.profile?.activity;
  if (!activity || !state.plan) return null;
  return aerobicMinutes(activity, state.plan.level) * 60;
}

/**
 * Elapsed time comes from the saved start time, never from counting ticks, so it stays right
 * however long the phone was locked or the browser closed.
 */
export function elapsedSeconds(session: AerobicSession, now: number): number {
  return Math.max(0, Math.floor((now - session.startedAt) / 1000));
}

export function startAerobic(state: PlanState, date: string, now: number): void {
  state.aerobicSession = { date, startedAt: now };
}

/**
 * Today's running timer. A timer left running from an earlier day is dropped (and reported),
 * so a forgotten timer can't be logged as a 14-hour swim. Damaged saved data is dropped too.
 */
export function currentAerobicSession(
  state: PlanState,
  today: string,
): { session: AerobicSession | null; droppedFrom: string | null } {
  const session = state.aerobicSession;
  if (!session) return { session: null, droppedFrom: null };
  if (typeof session.startedAt !== "number" || typeof session.date !== "string") {
    delete state.aerobicSession;
    return { session: null, droppedFrom: null };
  }
  if (session.date !== today) {
    delete state.aerobicSession;
    return { session: null, droppedFrom: session.date };
  }
  return { session, droppedFrom: null };
}

/**
 * Ends the timer and logs it. Done only if the full target was reached without stopping;
 * otherwise "unfinished", which leaves the day open to try again. Returns the saved log.
 */
export function finishAerobic(state: PlanState, now: number): SessionLog | null {
  const session = state.aerobicSession;
  const target = targetSeconds(state);
  if (!session || target === null) return null;
  const elapsed = elapsedSeconds(session, now);
  const entry: SessionLog = {
    date: session.date,
    dayType: "aerobic",
    status: elapsed >= target ? "done" : "unfinished",
    effort: null,
    sore: false,
    minutes: Math.floor(elapsed / 60),
  };
  delete state.aerobicSession;
  recordLog(state, entry);
  return entry;
}
