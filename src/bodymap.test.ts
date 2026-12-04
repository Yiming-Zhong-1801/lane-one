import { describe, expect, it } from "vitest";
import { BODY_REGIONS, MUSCLE_LABEL, musclesText } from "./bodymap";
import { EXERCISES, type Muscle } from "./exercises";

describe("body map", () => {
  it("can draw every muscle an exercise might light up", () => {
    const drawn = new Set(BODY_REGIONS.map((region) => region.muscle));
    for (const muscle of Object.keys(MUSCLE_LABEL) as Muscle[]) {
      expect(drawn, `${muscle} has no shape on the body map`).toContain(muscle);
    }
  });

  it("lights up at least one body part for every exercise, with no repeats", () => {
    for (const [id, exercise] of Object.entries(EXERCISES)) {
      expect(exercise.muscles.length, `${id} highlights nothing`).toBeGreaterThan(0);
      expect(new Set(exercise.muscles).size, `${id} lists a muscle twice`).toBe(exercise.muscles.length);
    }
  });

  it("names the muscles in plain words for the caption", () => {
    expect(musclesText(EXERCISES.inclinepush.muscles)).toBe("chest, shoulders and arms");
    expect(musclesText(["heart", "quads"])).toBe("heart and lungs and front of thighs");
    expect(musclesText(["core"])).toBe("abs");
  });
});
