import type { PlanState } from "./plan";
import { DEFAULT_PLAN_NAME, addPlan, emptyBook, type NamedPlan, type PlanBook } from "./plans";

const PLAN_BOOK_KEY = "lane-one:v2";
/** Where the app kept its single plan before it supported several. Read once to move it over, never written. */
const SINGLE_PLAN_KEY = "lane-one:v1";
const MUTED_KEY = "lane-one:muted";

export type KeyValueStorage = Pick<Storage, "getItem" | "setItem">;

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/** Light shape check of one plan's data, so damaged saved data can't crash the app. */
function looksLikePlanState(value: unknown): value is PlanState {
  return (
    isObject(value) &&
    Array.isArray(value.logs) &&
    isObject(value.coach) &&
    isObject(value.profile) &&
    isObject(value.plan) &&
    Array.isArray(value.plan.basePattern) &&
    value.plan.basePattern.length === 7
  );
}

function looksLikeNamedPlan(value: unknown): value is NamedPlan {
  return (
    isObject(value) && typeof value.id === "string" && typeof value.name === "string" && looksLikePlanState(value.state)
  );
}

/** Keeps every plan that looks intact, so one damaged plan doesn't cost the user the others. */
function repairBook(value: unknown): PlanBook {
  if (!isObject(value) || !Array.isArray(value.plans)) return emptyBook();
  const plans = value.plans.filter(looksLikeNamedPlan);
  const savedActive = plans.find((entry) => entry.id === value.activeId);
  return { plans, activeId: (savedActive ?? plans[0])?.id ?? null };
}

/** Moves a plan saved by the single-plan version of the app into a new plan book. */
function bookFromSinglePlan(saved: string | null | undefined): PlanBook {
  const book = emptyBook();
  if (!saved) return book;
  const parsed: unknown = JSON.parse(saved);
  if (looksLikePlanState(parsed)) addPlan(book, DEFAULT_PLAN_NAME, parsed);
  return book;
}

export function loadPlanBook(storage: KeyValueStorage | null): PlanBook {
  try {
    const saved = storage?.getItem(PLAN_BOOK_KEY);
    if (saved) return repairBook(JSON.parse(saved));
    return bookFromSinglePlan(storage?.getItem(SINGLE_PLAN_KEY));
  } catch {
    return emptyBook();
  }
}

/** Returns false if the browser refused to save (for example, storage is full or blocked). */
export function savePlanBook(storage: KeyValueStorage | null, book: PlanBook): boolean {
  return trySetItem(storage, PLAN_BOOK_KEY, JSON.stringify(book));
}

/** Whether the workout timer's beep is muted. Defaults to sound on. */
export function loadMuted(storage: KeyValueStorage | null): boolean {
  try {
    return storage?.getItem(MUTED_KEY) === "true";
  } catch {
    return false;
  }
}

export function saveMuted(storage: KeyValueStorage | null, muted: boolean): boolean {
  return trySetItem(storage, MUTED_KEY, String(muted));
}

function trySetItem(storage: KeyValueStorage | null, key: string, value: string): boolean {
  if (!storage) return false;
  try {
    storage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}
