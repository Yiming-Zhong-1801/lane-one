// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { SORE_MUSCLES, soreMusclePicker, toggleMuscle, validSoreMuscles } from "./bodymap";
import type { Muscle } from "./exercises";

function pickerWith(initial: Muscle[] = []) {
  const changes: Muscle[][] = [];
  const picker = soreMusclePicker(initial, (muscles) => changes.push(muscles));
  document.body.replaceChildren(picker);
  const shapes = (muscle: string) => [...picker.querySelectorAll<SVGElement>(`svg [data-muscle="${muscle}"]`)];
  const nameButton = (muscle: string) => picker.querySelector<HTMLButtonElement>(`button[data-muscle="${muscle}"]`);
  const caption = () => picker.querySelector("figcaption")?.textContent;
  return { picker, changes, shapes, nameButton, caption };
}

describe("tapping where it's sore", () => {
  it("lights up both thighs when one is tapped, and names them", () => {
    const { changes, shapes, nameButton, caption } = pickerWith();
    expect(caption()).toBe("Nothing marked sore.");

    shapes("quads")[0].dispatchEvent(new MouseEvent("click", { bubbles: true }));

    expect(changes.at(-1)).toEqual(["quads"]);
    expect(shapes("quads")).toHaveLength(2);
    for (const shape of shapes("quads")) expect(shape.classList.contains("bodymap-sore")).toBe(true);
    expect(nameButton("quads")?.getAttribute("aria-pressed")).toBe("true");
    expect(caption()).toBe("Sore: front of thighs");
  });

  it("clears a muscle when it is tapped again, by name or on the body", () => {
    const { changes, shapes, nameButton, caption } = pickerWith(["glutes", "quads"]);
    nameButton("quads")?.click();
    expect(changes.at(-1)).toEqual(["glutes"]);
    expect(shapes("quads")[0].classList.contains("bodymap-off")).toBe(true);

    shapes("glutes")[1].dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(changes.at(-1)).toEqual([]);
    expect(caption()).toBe("Nothing marked sore.");
  });

  it("starts with what was saved before", () => {
    const { shapes, caption } = pickerWith(["chest", "arms"]);
    expect(shapes("chest")[0].classList.contains("bodymap-sore")).toBe(true);
    expect(caption()).toBe("Sore: chest and arms");
  });

  it("can't mark the heart, head, hands, or feet sore", () => {
    const { picker } = pickerWith();
    expect(picker.querySelector('[data-muscle="heart"]')).toBeNull();
    const tappable = new Set([...picker.querySelectorAll("svg [data-muscle]")].map((shape) => shape.getAttribute("data-muscle")));
    expect([...tappable].sort()).toEqual([...SORE_MUSCLES].sort());
  });

  it("works from the keyboard", () => {
    const { changes, shapes } = pickerWith();
    shapes("calves")[0].dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    expect(changes.at(-1)).toEqual(["calves"]);
  });
});

describe("the list of sore muscles", () => {
  it("stays in head-to-toe order whatever order they're tapped in", () => {
    expect(toggleMuscle(toggleMuscle([], "calves"), "shoulders")).toEqual(["shoulders", "calves"]);
  });

  it("drops anything that isn't a muscle when reading saved data", () => {
    expect(validSoreMuscles(["quads", "heart", "elbow", 3])).toEqual(["quads"]);
    expect(validSoreMuscles("quads")).toEqual([]);
    expect(validSoreMuscles(undefined)).toEqual([]);
  });
});
