import { describe, expect, it } from "vitest";
import { currentAerobicSession, finishAerobic, startAerobic, targetSeconds } from "./aerobicTimer";
import { freshState, logForDate, startPlan, type PlanState } from "./plan";
import { activePlan, addPlan, emptyBook, todayStatus } from "./plans";
import { loadPlanBook, savePlanBook, type KeyValueStorage } from "./storage";

const TODAY = "2026-11-19";
const START = Date.parse("2026-11-19T07:00:00");
const MINUTE = 60_000;

/** A swim plan at the starting level, so the target is 20 minutes. */
function swimPlan(): PlanState {
  const state = freshState();
  startPlan(state, { goal: "aerobic", daysPerWeek: 3, activity: "swim" }, TODAY);
  return state;
}

describe("the aerobic timer", () => {
  it("asks a starting swimmer for 20 minutes", () => {
    expect(targetSeconds(swimPlan())).toBe(20 * 60);
  });

  it("marks today done after the full time, and saves the real minutes when the swim ran over", () => {
    const state = swimPlan();
    startAerobic(state, TODAY, START);
    const entry = finishAerobic(state, START + 26 * MINUTE + 30_000);

    expect(entry).toMatchObject({ status: "done", minutes: 26, dayType: "aerobic" });
    expect(todayStatus(state, TODAY)).toBe("done");
    expect(state.aerobicSession).toBeUndefined();
  });

  it("does not count 15 of 20 minutes: today stays not yet, and the ledger says unfinished", () => {
    const state = swimPlan();
    startAerobic(state, TODAY, START);
    const entry = finishAerobic(state, START + 15 * MINUTE);

    expect(entry).toMatchObject({ status: "unfinished", minutes: 15 });
    expect(todayStatus(state, TODAY)).toBe("not-yet");
  });

  it("does not count stopping one second short of the target", () => {
    const state = swimPlan();
    startAerobic(state, TODAY, START);
    expect(finishAerobic(state, START + 20 * MINUTE - 1000)?.status).toBe("unfinished");
  });

  it("lets the user try again the same day, keeping one entry that counts once", () => {
    const state = swimPlan();
    startAerobic(state, TODAY, START);
    finishAerobic(state, START + 10 * MINUTE);
    startAerobic(state, TODAY, START + 60 * MINUTE);
    finishAerobic(state, START + 81 * MINUTE);

    expect(state.logs).toHaveLength(1);
    expect(logForDate(state, TODAY)).toMatchObject({ status: "done", minutes: 21 });
    expect(state.coach.sessionsSinceReview).toBe(1);
  });

  it("shows the plan as in progress while the timer runs", () => {
    const state = swimPlan();
    startAerobic(state, TODAY, START);
    expect(todayStatus(state, TODAY)).toBe("running");
  });

  it("keeps the right time when the app is closed and reopened mid-swim", () => {
    const saved = new Map<string, string>();
    const storage: KeyValueStorage = {
      getItem: (key) => saved.get(key) ?? null,
      setItem: (key, value) => void saved.set(key, value),
    };
    const state = swimPlan();
    startAerobic(state, TODAY, START);
    const book = emptyBook();
    addPlan(book, "Pool", state);
    savePlanBook(storage, book);

    const reopened = activePlan(loadPlanBook(storage))?.state;
    if (!reopened) throw new Error("the plan should survive reopening");
    expect(finishAerobic(reopened, START + 22 * MINUTE)).toMatchObject({ status: "done", minutes: 22 });
  });

  it("drops a timer left running from an earlier day instead of counting it", () => {
    const state = swimPlan();
    startAerobic(state, "2026-11-18", START - 24 * 60 * MINUTE);
    const result = currentAerobicSession(state, TODAY);

    expect(result).toEqual({ session: null, droppedFrom: "2026-11-18" });
    expect(state.aerobicSession).toBeUndefined();
    expect(state.logs).toHaveLength(0);
  });
});
