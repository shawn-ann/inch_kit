import { describe, expect, it } from "vitest";
import { getNextIssue } from "../src/issue";

describe("getNextIssue", () => {
  it("increments the latest issue for the next draw in the same year", () => {
    const now = new Date("2026-11-30T12:00:00+08:00");

    expect(getNextIssue("2026138", now)).toBe("2026139");
  });

  it("uses the current draw before the 21:15 cutoff", () => {
    const now = new Date("2026-12-01T20:00:00+08:00");

    expect(getNextIssue("2026137", now)).toBe("2026138");
  });

  it("moves to the next draw after the 21:15 cutoff", () => {
    const now = new Date("2026-12-01T22:00:00+08:00");

    expect(getNextIssue("2026138", now)).toBe("2026139");
  });

  it("rolls over to the next year's first issue", () => {
    const now = new Date("2026-12-31T22:00:00+08:00");

    expect(getNextIssue("2026151", now)).toBe("2027001");
  });
});
