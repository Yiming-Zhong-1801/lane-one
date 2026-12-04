import { describe, expect, it } from "vitest";
import { addDays } from "./dates";
import { canMarkSoreness, editPastDay, markPastSoreness, pastDay, pastDayProblem } from "./pastDays";
import { freshState, logForDate, recordLog, startPlan, type PlanState, type Profile } from "./plan";
import { progressFor } from "./progress";
import { lastTimeReps, repsByWeek } from "./reps";

const START = "2026-11-02";

function planFrom(profile: Profile): PlanState {
  const state = freshState();
  startPlan(state, profile, START);
  return state;
}

/** A 3-day general plan: training on days 1, 3 and 6 of each week (Nov 2, 4, 7, then 9, 11, 14, ...). */
const general = (): PlanState => planFrom({ goal: "general", daysPerWeek: 3 });
/** A balanced swim plan: Full body A on Nov 2, a swim on Nov 4. */
const balancedSwim = (): PlanState => planFrom({ goal: "balanced", daysPerWeek: 3, activity: "swim" });

describe("which days can be edited", () => {
  it("allows any day from the plan's first day up to yesterday", () => {
    const state = general();
    expect(pastDayProblem(state, START, "2026-11-29")).toBeNull();
    expect(pastDayProblem(state, "2026-11-28", "2026-11-29")).toBeNull();
  });

  it("refuses days before the plan started, today, and the future", () => {
    const state = general();
    expect(pastDayProblem(state, addDays(START, -1), "2026-11-29")).toMatch(/before this plan started/);
    expect(pastDayProblem(state, "2026-11-29", "2026-11-29")).toMatch(/today/);
    expect(pastDayProblem(state, "2026-11-30", "2026-11-29")).toMatch(/hasn't happened/);
    expect(editPastDay(state, "2026-11-30", "2026-11-29", "done", 3)).not.toBeNull();
    expect(state.logs).toEqual([]);
  });
});

describe("filling in and fixing a past strength day", () => {
  it("marks a forgotten workout done with how it felt, and it shows in progress", () => {
    const state = general();
    expect(editPastDay(state, START, "2026-11-10", "done", 4)).toBeNull();

    expect(logForDate(state, START)).toMatchObject({ status: "done", effort: 4, dayType: "full-a" });
    expect(progressFor(state, "2026-11-10").daysTrained).toBe(1);
  });

  it("changes a logged day instead of adding a second entry", () => {
    const state = general();
    editPastDay(state, START, "2026-11-10", "done", 2);
    editPastDay(state, START, "2026-11-10", "skipped", null);

    expect(state.logs).toHaveLength(1);
    expect(logForDate(state, START)).toMatchObject({ status: "skipped", effort: null });
    expect(progressFor(state, "2026-11-10").daysTrained).toBe(0);
  });

  it("removes a day's log when set to not logged", () => {
    const state = general();
    editPastDay(state, START, "2026-11-10", "done", 3);
    editPastDay(state, START, "2026-11-10", "none", null);
    expect(logForDate(state, START)).toBeUndefined();
  });

  it("keeps a day's soreness when only the status changes", () => {
    const state = general();
    recordLog(state, { date: START, dayType: "full-a", status: "done", effort: 3, sore: true });
    editPastDay(state, START, "2026-11-10", "done", 5);
    expect(logForDate(state, START)?.sore).toBe(true);
  });

  it("has nothing to log on a rest day", () => {
    const state = general();
    const restDay = "2026-11-03";
    expect(pastDay(state, restDay)?.choices).toEqual([]);
    expect(editPastDay(state, restDay, "2026-11-10", "done", 3)).not.toBeNull();
  });
});

describe("past swim days", () => {
  const swimDay = "2026-11-04";

  it("can only be skipped or left unlogged when the app didn't time them", () => {
    const state = balancedSwim();
    expect(pastDay(state, swimDay)?.dayType).toBe("aerobic");
    expect(pastDay(state, swimDay)?.choices).toEqual(["skipped", "none"]);
    expect(editPastDay(state, swimDay, "2026-11-10", "done", 3)).not.toBeNull();
    expect(logForDate(state, swimDay)).toBeUndefined();
  });

  it("keeps the timer's result for a swim the app timed", () => {
    const state = balancedSwim();
    recordLog(state, { date: swimDay, dayType: "aerobic", status: "done", effort: 3, sore: false, minutes: 22 });
    expect(pastDay(state, swimDay)?.choices).toEqual([]);
    expect(editPastDay(state, swimDay, "2026-11-10", "skipped", null)).not.toBeNull();
    expect(logForDate(state, swimDay)?.minutes).toBe(22);
  });
});

describe("the coach and edited days", () => {
  it("counts a filled-in day toward the coach's next review", () => {
    const state = general();
    editPastDay(state, "2026-11-02", "2026-11-10", "done", 1);
    editPastDay(state, "2026-11-04", "2026-11-10", "done", 1);
    expect(state.coach.lastNote).toBeNull();
    editPastDay(state, "2026-11-07", "2026-11-10", "done", 1);

    // Three easy, finished days fill the 3-day plan's week, so the coach turns it up.
    expect(state.coach.lastNote).toMatch(/difficulty up/);
    expect(state.plan?.level).toBe(4);
  });

  it("doesn't count a day twice when it is changed", () => {
    const state = general();
    editPastDay(state, "2026-11-02", "2026-11-10", "done", 3);
    editPastDay(state, "2026-11-02", "2026-11-10", "skipped", null);
    editPastDay(state, "2026-11-02", "2026-11-10", "done", 3);
    expect(state.coach.sessionsSinceReview).toBe(1);
  });

  it("takes a removed day back out of the next review", () => {
    const state = general();
    editPastDay(state, "2026-11-02", "2026-11-10", "done", 3);
    editPastDay(state, "2026-11-04", "2026-11-10", "done", 3);
    editPastDay(state, "2026-11-02", "2026-11-10", "none", null);
    expect(state.coach.sessionsSinceReview).toBe(1);

    // Only two days remain logged, so no review happens early.
    editPastDay(state, "2026-11-07", "2026-11-10", "done", 3);
    expect(state.coach.lastNote).toBeNull();
  });

  it("leaves a week the coach already reviewed as it was", () => {
    const state = general();
    for (const date of ["2026-11-02", "2026-11-04", "2026-11-07"]) editPastDay(state, date, "2026-11-10", "done", 1);
    expect(state.plan?.level).toBe(4);

    editPastDay(state, "2026-11-02", "2026-11-10", "none", null);
    expect(state.plan?.level).toBe(4);
    expect(state.coach.sessionsSinceReview).toBe(0);
  });
});

describe("marking where a past day left you sore", () => {
  it("saves the tapped muscles with a done day, and the coach sees it as sore", () => {
    const state = general();
    editPastDay(state, START, "2026-11-10", "done", 3, ["glutes", "quads"]);
    expect(logForDate(state, START)).toMatchObject({ sore: true, soreMuscles: ["glutes", "quads"] });
  });

  it("is no longer sore once every muscle is cleared", () => {
    const state = general();
    editPastDay(state, START, "2026-11-10", "done", 3, ["quads"]);
    editPastDay(state, START, "2026-11-10", "done", 3, []);
    expect(logForDate(state, START)).toMatchObject({ sore: false, soreMuscles: [] });
  });

  it("keeps a plain 'sore' from before areas could be tapped, unless the body is touched", () => {
    const state = general();
    recordLog(state, { date: START, dayType: "full-a", status: "done", effort: 3, sore: true });
    editPastDay(state, START, "2026-11-10", "done", 4, null);
    expect(logForDate(state, START)?.sore).toBe(true);
  });

  it("lets a timed swim be marked sore without changing what the timer recorded", () => {
    const state = balancedSwim();
    const swimDay = "2026-11-04";
    recordLog(state, { date: swimDay, dayType: "aerobic", status: "done", effort: 3, sore: false, minutes: 22 });
    const day = pastDay(state, swimDay);
    expect(day && canMarkSoreness(day)).toBe(true);

    expect(markPastSoreness(state, swimDay, "2026-11-10", ["shoulders"])).toBeNull();
    expect(logForDate(state, swimDay)).toMatchObject({ status: "done", minutes: 22, sore: true, soreMuscles: ["shoulders"] });
  });

  it("can't mark a day sore that wasn't trained", () => {
    const state = balancedSwim();
    expect(markPastSoreness(state, "2026-11-04", "2026-11-10", ["shoulders"])).not.toBeNull();
    expect(markPastSoreness(state, "2026-11-03", "2026-11-10", ["shoulders"])).not.toBeNull();
  });
});

describe("reps on a day changed to skipped", () => {
  // Found in the pre-feedback check: a skipped day kept its reps, and they still counted.
  it("stop counting toward reps vs target and 'beat it'", () => {
    const state = general();
    recordLog(state, {
      date: START,
      dayType: "full-a",
      status: "done",
      effort: 3,
      sore: false,
      reps: [{ exerciseId: "squat", target: 9, done: [4, 4] }],
    });
    editPastDay(state, START, "2026-11-08", "skipped", null);

    expect(logForDate(state, START)?.reps).toBeUndefined();
    expect(repsByWeek(state.logs, "2026-11-08", 1)[0]).toMatchObject({ done: 0, target: 0 });
    expect(lastTimeReps(state.logs, "2026-11-08").size).toBe(0);
  });

  it("are ignored even if older data still carries them", () => {
    const state = general();
    recordLog(state, {
      date: START,
      dayType: "full-a",
      status: "skipped",
      effort: null,
      sore: false,
      reps: [{ exerciseId: "squat", target: 9, done: [4, 4] }],
    });
    expect(repsByWeek(state.logs, "2026-11-08", 1)[0].target).toBe(0);
    expect(lastTimeReps(state.logs, "2026-11-08").size).toBe(0);
  });
});

describe("looking at earlier weeks of progress", () => {
  it("shows the four weeks ending on a chosen day, never before the plan started", () => {
    const state = general();
    const today = "2026-12-20";
    expect(progressFor(state, today).hasEarlierDays).toBe(true);

    const earlier = progressFor(state, today, addDays(today, -28));
    expect(earlier.recentDays[0].date).toBe(START);
    expect(earlier.recentDays.at(-1)?.date).toBe("2026-11-22");
    expect(earlier.hasEarlierDays).toBe(false);
  });
});
