// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toDateString } from "./dates";
import { freshState, recordLog, startPlan } from "./plan";

const BOOK_KEY = "lane-one:v2";
const today = toDateString(new Date());

/** Starts the whole app on a plan whose first day is today (a workout day), optionally already complete. */
async function openAppWithTodayComplete(complete = true): Promise<void> {
  const state = freshState();
  startPlan(state, { goal: "general", daysPerWeek: 3 }, today);
  if (complete) recordLog(state, { date: today, dayType: "full-a", status: "done", effort: 3, sore: false });
  localStorage.clear();
  localStorage.setItem(BOOK_KEY, JSON.stringify({ plans: [{ id: "p1", name: "Mine", state }], activeId: "p1" }));
  document.body.innerHTML = '<div id="app"></div>';
  vi.resetModules();
  await import("./main");
}

function savedLog() {
  return JSON.parse(localStorage.getItem(BOOK_KEY) ?? "{}").plans[0].state.logs[0];
}

function buttonNamed(text: string): HTMLButtonElement | undefined {
  return Array.from(document.querySelectorAll<HTMLButtonElement>("button")).find((node) => node.textContent === text);
}

describe("soreness before a workout is marked complete", () => {
  beforeEach(async () => {
    await openAppWithTodayComplete(false);
  });

  it("is a small link, not the whole body figure", () => {
    expect(document.querySelector(".logcard .sorepicker")).toBeNull();
    expect(buttonNamed("Sore anywhere? Tap to mark where")).toBeDefined();
  });

  it("opens the figure when tapped, and what's marked is saved with Mark complete", () => {
    buttonNamed("Sore anywhere? Tap to mark where")?.click();
    document.querySelector<HTMLButtonElement>('.logcard button[data-muscle="calves"]')?.click();
    buttonNamed("Mark complete")?.click();

    expect(savedLog()).toMatchObject({ status: "done", sore: true, soreMuscles: ["calves"] });
  });

  it("names the history section History", () => {
    expect(document.querySelector(".ledger-section h2")?.textContent).toBe("History");
  });
});

describe("changing how a completed workout felt", () => {
  // A classmate tapped "Update log", saw nothing change, and couldn't tell whether it had saved.
  beforeEach(async () => {
    await openAppWithTodayComplete();
  });

  it("has no Update log button to wonder about", () => {
    expect(buttonNamed("Update log")).toBeUndefined();
    expect(document.querySelector(".logcard")?.textContent).toContain("Changes to how it felt save automatically");
  });

  it("saves the moment a feeling is tapped, and says so", () => {
    buttonNamed("Hard")?.click();

    expect(document.querySelector(".autosave-note")?.textContent).toBe("✓ Saved");
    expect(savedLog()).toMatchObject({ status: "done", effort: 4 });
    expect(document.querySelector(".ledger-section")?.textContent).toContain("felt hard");
  });

  it("saves a sore muscle the moment it is tapped", () => {
    const thighs = document.querySelector<HTMLButtonElement>('.logcard button[data-muscle="quads"]');
    thighs?.click();

    // The confirmation appears under the body, near the tap, not up by "How did it feel?".
    const notes = Array.from(document.querySelectorAll(".autosave-note"), (note) => note.textContent);
    expect(notes).toEqual(["", "✓ Saved"]);
    expect(savedLog()).toMatchObject({ sore: true, soreMuscles: ["quads"] });
  });

  it("can still be switched to skipped from a small link", () => {
    buttonNamed("Didn't do it? Mark as skipped")?.click();

    expect(savedLog()).toMatchObject({ status: "skipped", effort: null });
    expect(buttonNamed("Mark complete")).toBeDefined();
  });
});

describe("looking at the plan mid-workout", () => {
  // A classmate wanted to check the week's plan without quitting the timer.
  beforeEach(async () => {
    // The test browser can't scroll; the app's scroll-to-top is irrelevant here.
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    await openAppWithTodayComplete(false);
    buttonNamed("Start workout")?.click();
  });

  it("shows the plan with a Resume bar, and Resume goes back to the same exercise", () => {
    const exerciseName = document.querySelector(".workout-name")?.textContent;
    buttonNamed("Back to plan")?.click();

    expect(document.querySelector(".workout")).toBeNull();
    expect(document.querySelector(".paused-bar")?.textContent).toContain("Workout paused");
    expect(document.body.textContent).toContain("Next 7 days");
    expect(buttonNamed("Start workout")).toBeUndefined();

    document.querySelector<HTMLButtonElement>(".paused-bar button")?.click();
    expect(document.querySelector(".paused-bar")).toBeNull();
    expect(document.querySelector(".workout-name")?.textContent).toBe(exerciseName);
  });

  it("logs nothing while paused", () => {
    buttonNamed("Back to plan")?.click();
    expect(savedLog()).toBeUndefined();
  });
});
