import { describe, expect, it } from "vitest";
import { freshState, recordLog, startPlan, type PlanState } from "./plan";
import { DEFAULT_PLAN_NAME, activePlan, addPlan, emptyBook } from "./plans";
import { loadPlanBook, savePlanBook, type KeyValueStorage } from "./storage";

function memoryStorage(): KeyValueStorage {
  const values = new Map<string, string>();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => {
      values.set(key, value);
    },
  };
}

/** A plan that has been used for one day, so there is a log to lose. */
function usedPlan(goal: "muscle" | "endurance"): PlanState {
  const state = freshState();
  startPlan(state, { goal, daysPerWeek: 4 }, "2026-11-02");
  recordLog(state, { date: "2026-11-02", dayType: "full-a", status: "done", effort: 3, sore: false });
  return state;
}

describe("saving and loading plans", () => {
  it("keeps every plan, its log, and which one is open after the page is reopened", () => {
    const storage = memoryStorage();
    const book = emptyBook();
    addPlan(book, "Strength", usedPlan("muscle"));
    const marathon = addPlan(book, "Marathon prep", usedPlan("endurance"));

    expect(savePlanBook(storage, book)).toBe(true);
    const reopened = loadPlanBook(storage);
    expect(reopened).toEqual(book);
    expect(activePlan(reopened)?.name).toBe(marathon.name);
  });

  it("starts with no plans when nothing has been saved yet", () => {
    expect(loadPlanBook(memoryStorage())).toEqual(emptyBook());
  });

  it("moves a plan saved by the single-plan version into the book, log and all", () => {
    const storage = memoryStorage();
    const oldPlan = usedPlan("muscle");
    storage.setItem("lane-one:v1", JSON.stringify(oldPlan));

    const book = loadPlanBook(storage);
    expect(book.plans).toHaveLength(1);
    expect(activePlan(book)).toMatchObject({ name: DEFAULT_PLAN_NAME, state: oldPlan });
  });

  it("keeps the intact plans when one saved plan is damaged", () => {
    const storage = memoryStorage();
    const book = emptyBook();
    const strength = addPlan(book, "Strength", usedPlan("muscle"));
    const saved = JSON.parse(JSON.stringify(book));
    saved.plans.push({ id: "broken", name: "Broken", state: { plan: { pattern: [] } } });
    saved.activeId = "broken";
    storage.setItem("lane-one:v2", JSON.stringify(saved));

    const reopened = loadPlanBook(storage);
    expect(reopened.plans.map((entry) => entry.name)).toEqual(["Strength"]);
    expect(reopened.activeId).toBe(strength.id);
  });

  it("starts with no plans instead of crashing when the saved data is unreadable", () => {
    const storage = memoryStorage();
    storage.setItem("lane-one:v2", "{not json");
    expect(loadPlanBook(storage)).toEqual(emptyBook());
  });

  it("reports failure when the browser refuses to save", () => {
    const fullStorage: KeyValueStorage = {
      getItem: () => null,
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
    };
    expect(savePlanBook(fullStorage, emptyBook())).toBe(false);
    expect(savePlanBook(null, emptyBook())).toBe(false);
  });
});
