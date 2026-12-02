import { describe, expect, it } from "vitest";
import type { Draw } from "../src/types";
import {
  GenerationValidationError,
  createSeededRng,
  computeWeights,
  isCandidateValid,
  isValidCandidateNumbers,
  validateGenerationParams,
} from "../src/generation";
import type { GenerationParams } from "../src/generation";

const draws: Draw[] = [
  {
    issue: "2026001",
    drawDate: "2026-01-01",
    reds: ["01", "02", "03", "04", "05", "06"],
    blue: "01",
  },
  {
    issue: "2026002",
    drawDate: "2026-01-03",
    reds: ["01", "02", "07", "08", "09", "10"],
    blue: "01",
  },
  {
    issue: "2026003",
    drawDate: "2026-01-05",
    reds: ["01", "11", "12", "13", "14", "15"],
    blue: "02",
  },
  {
    issue: "2026004",
    drawDate: "2026-01-07",
    reds: ["01", "16", "17", "18", "19", "20"],
    blue: "03",
  },
];

function weightOf(
  weights: { number: string; weight: number }[],
  number: string,
): number {
  return weights.find((item) => item.number === number)?.weight ?? 0;
}

function params(overrides: Partial<GenerationParams> = {}): GenerationParams {
  return {
    range: 50,
    count: 5,
    strategies: ["hot", "cold", "omission", "balanced", "random"],
    constraints: ["sum"],
    displayMetrics: [],
    ...overrides,
  };
}

describe("createSeededRng", () => {
  it("is deterministic for the same seed and differs across seeds", () => {
    const first = createSeededRng(42);
    const second = createSeededRng(42);
    const other = createSeededRng(43);

    const firstValues = [first(), first(), first()];
    const secondValues = [second(), second(), second()];
    const otherValues = [other(), other(), other()];

    expect(firstValues).toEqual(secondValues);
    expect(firstValues).not.toEqual(otherValues);
    expect(firstValues.every((value) => value >= 0 && value < 1)).toBe(true);
  });
});

describe("computeWeights", () => {
  it("rewards frequent numbers for the hot strategy", () => {
    const { red } = computeWeights(draws, "hot");

    expect(weightOf(red, "01")).toBeGreaterThan(weightOf(red, "33"));
    expect(weightOf(red, "01")).toBe(5);
    expect(weightOf(red, "33")).toBe(1);
  });

  it("rewards rare numbers for the cold strategy", () => {
    const { red } = computeWeights(draws, "cold");

    expect(weightOf(red, "33")).toBeGreaterThan(weightOf(red, "01"));
    expect(weightOf(red, "01")).toBe(1);
    expect(weightOf(red, "33")).toBe(5);
  });

  it("rewards long omissions", () => {
    const { red } = computeWeights(draws, "omission");

    expect(weightOf(red, "33")).toBeGreaterThan(weightOf(red, "01"));
    expect(weightOf(red, "01")).toBe(1);
    expect(weightOf(red, "33")).toBe(5);
  });

  it("uses the geometric mean for the balanced strategy", () => {
    const { red } = computeWeights(draws, "balanced");

    expect(weightOf(red, "02")).toBeCloseTo(Math.sqrt(3 * 3));
    expect(weightOf(red, "01")).toBeCloseTo(Math.sqrt(5 * 1));
  });

  it("uses uniform weights for the random strategy", () => {
    const { red, blue } = computeWeights(draws, "random");

    expect(red.every((item) => item.weight === 1)).toBe(true);
    expect(blue.every((item) => item.weight === 1)).toBe(true);
    expect(red).toHaveLength(33);
    expect(blue).toHaveLength(16);
  });
});

describe("isCandidateValid", () => {
  const valid = {
    reds: ["02", "14", "19", "21", "24", "27"],
    blue: "10",
  };

  it("accepts a candidate that satisfies all selected constraints", () => {
    expect(
      isCandidateValid(valid.reds, valid.blue, [
        "sum",
        "odd-even",
        "big-small",
        "zones",
      ]),
    ).toBe(true);
  });

  it("rejects an out-of-range sum when sum is selected", () => {
    const low = ["01", "02", "03", "04", "05", "06"];
    expect(isCandidateValid(low, "10", ["sum"])).toBe(false);
  });

  it("rejects an invalid odd count when odd-even is selected", () => {
    const allEven = ["02", "04", "06", "08", "10", "12"];
    expect(isCandidateValid(allEven, "10", ["odd-even"])).toBe(false);
  });

  it("rejects an invalid big count when big-small is selected", () => {
    const allSmall = ["01", "02", "03", "04", "05", "06"];
    expect(isCandidateValid(allSmall, "10", ["big-small"])).toBe(false);
  });

  it("rejects an empty or overloaded zone when zones is selected", () => {
    const allZoneOne = ["01", "02", "03", "04", "05", "06"];
    expect(isCandidateValid(allZoneOne, "10", ["zones"])).toBe(false);
  });

  it("ignores constraints that were not selected", () => {
    const allSmall = ["01", "02", "03", "04", "05", "06"];
    expect(isCandidateValid(allSmall, "10", [])).toBe(true);
  });
});

describe("isValidCandidateNumbers", () => {
  it("accepts boundary numbers", () => {
    expect(
      isValidCandidateNumbers(["01", "16", "17", "20", "25", "33"], "16"),
    ).toBe(true);
  });

  it("rejects duplicate, out-of-range and incomplete numbers", () => {
    expect(
      isValidCandidateNumbers(["01", "01", "03", "04", "05", "06"], "10"),
    ).toBe(false);
    expect(
      isValidCandidateNumbers(["01", "02", "03", "04", "05", "34"], "10"),
    ).toBe(false);
    expect(
      isValidCandidateNumbers(["01", "02", "03", "04", "05"], "10"),
    ).toBe(false);
    expect(
      isValidCandidateNumbers(["01", "02", "03", "04", "05", "06"], "17"),
    ).toBe(false);
  });
});

describe("validateGenerationParams", () => {
  it("accepts valid params and empty constraints/display metrics", () => {
    expect(() => validateGenerationParams(params())).not.toThrow();
    expect(() =>
      validateGenerationParams(
        params({ constraints: [], displayMetrics: [] }),
      ),
    ).not.toThrow();
  });

  it("rejects empty or duplicate strategies", () => {
    expect(() => validateGenerationParams(params({ strategies: [] }))).toThrow(
      GenerationValidationError,
    );
    expect(() =>
      validateGenerationParams(params({ strategies: ["hot", "hot"] })),
    ).toThrow(GenerationValidationError);
  });

  it("rejects invalid count, range, constraints and display metrics", () => {
    expect(() =>
      validateGenerationParams(params({ count: 4 as unknown as 3 })),
    ).toThrow(GenerationValidationError);
    expect(() =>
      validateGenerationParams(params({ range: "all" as unknown as 30 })),
    ).toThrow(GenerationValidationError);
    expect(() =>
      validateGenerationParams(
        params({ constraints: ["bogus" as unknown as "sum"] }),
      ),
    ).toThrow(GenerationValidationError);
    expect(() =>
      validateGenerationParams(
        params({ displayMetrics: ["bogus" as unknown as "consecutive-repeat"] }),
      ),
    ).toThrow(GenerationValidationError);
  });
});
