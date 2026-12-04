import { describe, expect, it } from "vitest";
import { cycleInfo, freshState, recordLog, startPlan, type PlanState } from "./plan";
import {
  activePlan,
  addPlan,
  emptyBook,
  planNameProblem,
  removePlan,
  renamePlan,
  startingView,
  todayStatus,
} from "./plans";

function newState(): PlanState {
  const state = freshState();
  startPlan(state, { goal: "general", daysPerWeek: 3 }, "2026-11-15");
  return state;
}

describe("adding plans", () => {
  it("keeps the first plan when a second one is added, and opens the new one", () => {
    const book = emptyBook();
    addPlan(book, "My plan", newState());
    addPlan(book, "Mom", newState());

    expect(book.plans.map((entry) => entry.name)).toEqual(["My plan", "Mom"]);
    expect(activePlan(book)?.name).toBe("Mom");
  });

  it("keeps each plan's log separate", () => {
    const book = emptyBook();
    const mine = addPlan(book, "My plan", newState());
    const mom = addPlan(book, "Mom", newState());
    recordLog(mom.state, { date: "2026-11-15", dayType: "full-a", status: "done", effort: 3, sore: false });

    expect(mom.state.logs).toHaveLength(1);
    expect(mine.state.logs).toHaveLength(0);
  });
});

describe("naming a plan", () => {
  const book = emptyBook();
  addPlan(book, "My plan", newState());

  it("accepts a new name", () => {
    expect(planNameProblem(book, "Mom")).toBeNull();
  });

  it("asks for a name when it is blank", () => {
    expect(planNameProblem(book, "   ")).toBe("Give this plan a name.");
  });

  it("refuses a name another plan already has, ignoring case and spaces", () => {
    expect(planNameProblem(book, "  my PLAN ")).toBe('You already have a plan called "My plan".');
  });

  it("refuses a name longer than 30 characters", () => {
    expect(planNameProblem(book, "x".repeat(30))).toBeNull();
    expect(planNameProblem(book, "x".repeat(31))).toContain("30 characters");
  });
});

describe("renaming a plan", () => {
  function twoPlans() {
    const book = emptyBook();
    const mine = addPlan(book, "My plan", newState());
    recordLog(mine.state, { date: "2026-11-15", dayType: "full-a", status: "done", effort: 3, sore: false });
    const mom = addPlan(book, "Mom", newState());
    return { book, mine, mom };
  }

  it("changes the name and keeps the plan's log and level", () => {
    const { book, mine } = twoPlans();
    const levelBefore = mine.state.plan?.level;

    expect(renamePlan(book, mine.id, "  Morning runs ")).toBeNull();
    expect(mine.name).toBe("Morning runs");
    expect(mine.state.logs).toHaveLength(1);
    expect(mine.state.plan?.level).toBe(levelBefore);
  });

  it("allows changing only the capital letters of its own name", () => {
    const { book, mom } = twoPlans();
    expect(renamePlan(book, mom.id, "MOM")).toBeNull();
    expect(mom.name).toBe("MOM");
  });

  it("refuses another plan's name or a blank name, and keeps the old name", () => {
    const { book, mom } = twoPlans();
    expect(renamePlan(book, mom.id, "my plan")).toBe('You already have a plan called "My plan".');
    expect(renamePlan(book, mom.id, "   ")).toBe("Give this plan a name.");
    expect(mom.name).toBe("Mom");
  });
});

describe("deleting a plan", () => {
  it("removes only that plan and opens the one left", () => {
    const book = emptyBook();
    const mine = addPlan(book, "My plan", newState());
    const mom = addPlan(book, "Mom", newState());
    removePlan(book, mom.id);

    expect(book.plans).toEqual([mine]);
    expect(activePlan(book)).toBe(mine);
  });

  it("shows the list when several plans are left", () => {
    const book = emptyBook();
    addPlan(book, "My plan", newState());
    addPlan(book, "Dad", newState());
    const mom = addPlan(book, "Mom", newState());
    removePlan(book, mom.id);

    expect(book.plans).toHaveLength(2);
    expect(activePlan(book)).toBeUndefined();
  });

  it("leaves no plans when the last one is deleted", () => {
    const book = emptyBook();
    const only = addPlan(book, "My plan", newState());
    removePlan(book, only.id);

    expect(book.plans).toEqual([]);
    expect(book.activeId).toBeNull();
  });
});

describe("each plan's status today", () => {
  // A plan started 2026-11-15 trains on its first day; find its first rest day from the schedule itself.
  const trainingDay = "2026-11-15";
  function firstRestDay(state: PlanState): string {
    for (let day = 15; day < 22; day++) {
      const date = `2026-11-${day}`;
      if (state.plan && cycleInfo(state.plan, date).dayType === "rest") return date;
    }
    throw new Error("a 3-day plan should have a rest day in its first week");
  }

  it("is 'not yet' on a training day with nothing logged", () => {
    expect(todayStatus(newState(), trainingDay)).toBe("not-yet");
  });

  it("is 'done' once the session is marked complete", () => {
    const state = newState();
    recordLog(state, { date: trainingDay, dayType: "full-a", status: "done", effort: 3, sore: false });
    expect(todayStatus(state, trainingDay)).toBe("done");
  });

  it("is 'skipped' when the user skipped today", () => {
    const state = newState();
    recordLog(state, { date: trainingDay, dayType: "full-a", status: "skipped", effort: null, sore: false });
    expect(todayStatus(state, trainingDay)).toBe("skipped");
  });

  it("is 'rest' on a scheduled rest day, logged or not", () => {
    const state = newState();
    const restDay = firstRestDay(state);
    expect(todayStatus(state, restDay)).toBe("rest");
    recordLog(state, { date: restDay, dayType: "rest", status: "rest", effort: null, sore: false });
    expect(todayStatus(state, restDay)).toBe("rest");
  });

  it("only looks at today's log, not yesterday's", () => {
    const state = newState();
    recordLog(state, { date: "2026-11-14", dayType: "full-a", status: "done", effort: 3, sore: false });
    expect(todayStatus(state, trainingDay)).toBe("not-yet");
  });
});

describe("opening the app", () => {
  it("opens the only plan straight away", () => {
    const book = emptyBook();
    const only = addPlan(book, "My plan", newState());
    book.activeId = null;
    startingView(book);

    expect(activePlan(book)).toBe(only);
  });

  it("shows the list when there are several plans", () => {
    const book = emptyBook();
    addPlan(book, "My plan", newState());
    addPlan(book, "Mom", newState());
    startingView(book);

    expect(activePlan(book)).toBeUndefined();
  });
});
