import { describe, expect, it } from "vitest";
import { ATHLETE_QUOTES, quoteForDate } from "./quotes";

describe("daily athlete quote", () => {
  it("shows a different quote on back-to-back days", () => {
    expect(quoteForDate("2026-10-28")).not.toEqual(quoteForDate("2026-10-29"));
  });

  it("shows the same quote all day", () => {
    expect(quoteForDate("2026-10-28")).toBe(quoteForDate("2026-10-28"));
  });

  it("cycles through every quote before repeating, including dates before the rotation starts", () => {
    const seen = new Set<string>();
    for (let day = 1; day <= ATHLETE_QUOTES.length; day++) {
      seen.add(quoteForDate(`2025-12-${String(day).padStart(2, "0")}`).text);
    }
    expect(seen.size).toBe(ATHLETE_QUOTES.length);
  });

  it("gives every quote its text, athlete, and sport", () => {
    for (const quote of ATHLETE_QUOTES) {
      expect(quote.text).not.toBe("");
      expect(quote.athlete).not.toBe("");
      expect(quote.sport).not.toBe("");
    }
  });

  it("tells curious users about every athlete, with a secure link to read more", () => {
    for (const quote of ATHLETE_QUOTES) {
      expect(quote.highlights.length, quote.athlete).toBeGreaterThanOrEqual(2);
      expect(quote.moreInfoUrl, quote.athlete).toMatch(/^https:\/\/en\.wikipedia\.org\/wiki\//);
    }
  });
});
