import { cycleInfo, logForDate, type PlanState } from "./plan";

export const DEFAULT_PLAN_NAME = "My plan";
export const MAX_PLAN_NAME_LENGTH = 30;

/** One of the user's plans: a name they chose, and that plan's own level, log, swaps, and coach notes. */
export type NamedPlan = { id: string; name: string; state: PlanState };

/** Every plan saved on this device, and which one is open (null: the list of plans is showing). */
export type PlanBook = { plans: NamedPlan[]; activeId: string | null };

export function emptyBook(): PlanBook {
  return { plans: [], activeId: null };
}

export function activePlan(book: PlanBook): NamedPlan | undefined {
  return book.plans.find((entry) => entry.id === book.activeId);
}

/** Adds a plan to the book and opens it. */
export function addPlan(book: PlanBook, name: string, state: PlanState): NamedPlan {
  const entry: NamedPlan = { id: crypto.randomUUID(), name, state };
  book.plans.push(entry);
  book.activeId = entry.id;
  return entry;
}

/**
 * Why a name can't be used, or null if it can. Ignores spaces at the ends and letter case.
 * When renaming, pass the plan's own id so its current name doesn't count as taken.
 */
export function planNameProblem(book: PlanBook, name: string, renamingId?: string): string | null {
  const trimmed = name.trim();
  if (!trimmed) return "Give this plan a name.";
  if (trimmed.length > MAX_PLAN_NAME_LENGTH) return `Keep the name to ${MAX_PLAN_NAME_LENGTH} characters or fewer.`;
  const taken = book.plans.find(
    (entry) => entry.id !== renamingId && entry.name.toLowerCase() === trimmed.toLowerCase(),
  );
  if (taken) return `You already have a plan called "${taken.name}".`;
  return null;
}

/** Renames a plan, leaving its workouts and log alone. Returns why it couldn't, or null if it did. */
export function renamePlan(book: PlanBook, id: string, name: string): string | null {
  const entry = book.plans.find((candidate) => candidate.id === id);
  if (!entry) return "That plan no longer exists.";
  const problem = planNameProblem(book, name, id);
  if (problem) return problem;
  entry.name = name.trim();
  return null;
}

/**
 * Deletes a plan and decides what shows next: the only plan left opens by itself,
 * otherwise the list of plans shows (or the setup screen, once there are none).
 */
export function removePlan(book: PlanBook, id: string): void {
  book.plans = book.plans.filter((entry) => entry.id !== id);
  book.activeId = book.plans.length === 1 ? book.plans[0].id : null;
}

export type TodayStatus = "done" | "skipped" | "rest" | "running" | "not-yet";

/**
 * Where a plan stands today, for its card on the All plans page. A running aerobic timer shows
 * first, then what the user logged; an unfinished aerobic session still counts as "not yet",
 * since it can be tried again. Otherwise a scheduled rest day is "rest", and a training day "not yet".
 */
export function todayStatus(state: PlanState, date: string): TodayStatus {
  if (state.aerobicSession?.date === date) return "running";
  const log = logForDate(state, date);
  if (log) return log.status === "unfinished" ? "not-yet" : log.status;
  if (state.plan && cycleInfo(state.plan, date).dayType === "rest") return "rest";
  return "not-yet";
}

/** What shows when the app opens: the only plan straight away, or the list when there are several. */
export function startingView(book: PlanBook): void {
  book.activeId = book.plans.length === 1 ? book.plans[0].id : null;
}
