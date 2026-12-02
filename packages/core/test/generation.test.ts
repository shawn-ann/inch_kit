import { describe, expect, it } from "vitest";
import { ALL_BLUE_NUMBERS, ALL_RED_NUMBERS } from "../src/constants";
import {
  DEFAULT_GENERATION_PARAMS,
  GenerationImpossibleError,
  GenerationValidationError,
  generateCandidates,
  isCandidateValid,
} from "../src/generation";
import type { GenerationParams } from "../src/generation";
import type { Draw } from "../src/types";

function makeDraws(count: number): Draw[] {
  return Array.from({ length: count }, (_, index) => {
    const start = (index * 3) % ALL_RED_NUMBERS.length;
    const reds = Array.from({ length: 6 }, (_, offset) => {
      return ALL_RED_NUMBERS[(start + offset) % ALL_RED_NUMBERS.length]!;
    });

    return {
      issue: `2026${String(index + 1).padStart(3, "0")}`,
      drawDate: new Date(Date.UTC(2026, 0, 1 + index))
        .toISOString()
        .slice(0, 10),
      reds,
      blue: ALL_BLUE_NUMBERS[index % ALL_BLUE_NUMBERS.length]!,
    };
  });
}

const draws = makeDraws(50);

function params(overrides: Partial<GenerationParams> = {}): GenerationParams {
  return { ...DEFAULT_GENERATION_PARAMS, ...overrides };
}

function candidateKey(candidate: { reds: string[]; blue: string }): string {
  return `${candidate.reds.join(",")}|${candidate.blue}`;
}

describe("generateCandidates", () => {
  it("is deterministic for the same seed and params", () => {
    const first = generateCandidates(draws, params(), { seed: 123 });
    const second = generateCandidates(draws, params(), { seed: 123 });

    expect(first).toEqual(second);
  });

  it("uses the selected strategy order and cycles for five candidates", () => {
    const result = generateCandidates(
      draws,
      params({ strategies: ["hot", "cold", "omission", "balanced", "random"] }),
      { seed: 123 },
    );

    expect(result.candidates.map((candidate) => candidate.strategy)).toEqual([
      "hot",
      "cold",
      "omission",
      "balanced",
      "random",
    ]);
  });

  it("uses one strategy for every candidate when only one is selected", () => {
    const result = generateCandidates(
      draws,
      params({ strategies: ["random"] }),
      { seed: 124 },
    );

    expect(
      result.candidates.every((candidate) => candidate.strategy === "random"),
    ).toBe(true);
  });

  it("cycles multiple strategies in order", () => {
    const result = generateCandidates(
      draws,
      params({ strategies: ["hot", "omission", "random"] }),
      { seed: 125 },
    );

    expect(result.candidates.map((candidate) => candidate.strategy)).toEqual([
      "hot",
      "omission",
      "random",
      "hot",
      "omission",
    ]);
  });

  it("applies every selected constraint to every candidate", () => {
    const selected = params({
      strategies: ["random"],
      constraints: ["sum", "odd-even", "big-small", "zones"],
    });
    const result = generateCandidates(draws, selected, { seed: 456 });

    for (const candidate of result.candidates) {
      expect(
        isCandidateValid(
          candidate.reds,
          candidate.blue,
          selected.constraints,
        ),
      ).toBe(true);
    }
  });

  it("does not constrain sum when sum is not selected", () => {
    const result = generateCandidates(
      draws,
      params({ strategies: ["random"], constraints: [] }),
      { seed: 457 },
    );

    expect(
      result.candidates.every(
        (candidate) =>
          candidate.metrics.sum !== undefined &&
          candidate.metrics.sum >= 21 &&
          candidate.metrics.sum <= 183,
      ),
    ).toBe(true);
    expect(
      result.candidates.every(
        (candidate) => candidate.explanation.includes("和值") === false,
      ),
    ).toBe(true);
  });

  it("does not repeat candidates within one batch", () => {
    const result = generateCandidates(draws, params(), { seed: 789 });
    const keys = result.candidates.map(candidateKey);

    expect(new Set(keys).size).toBe(keys.length);
  });

  it("never repeats candidates when generating ten", () => {
    const result = generateCandidates(
      draws,
      params({ count: 10 }),
      { seed: 111 },
    );
    const keys = result.candidates.map(candidateKey);

    expect(keys).toHaveLength(10);
    expect(new Set(keys).size).toBe(10);
  });

  it("throws when the constraints cannot be satisfied", () => {
    expect(() =>
      generateCandidates(
        draws,
        params({ count: 3, strategies: ["random"], constraints: ["sum"] }),
        { rng: () => 0, maxAttemptsPerCandidate: 5 },
      ),
    ).toThrow(GenerationImpossibleError);
  });

  it("works with a short history and reports the actual period count", () => {
    const result = generateCandidates(
      draws.slice(0, 3),
      params({ count: 3 }),
      { seed: 444 },
    );

    expect(result.candidates).toHaveLength(3);
    expect(result.candidates[0]?.explanation).toContain("近 3 期");
  });

  it("throws GenerationValidationError for invalid params", () => {
    expect(() =>
      generateCandidates(draws, params({ strategies: [] })),
    ).toThrow(GenerationValidationError);
  });
});

describe("candidate explanations", () => {
  it("shows hot/cold details only for hot/cold/balanced strategies", () => {
    const result = generateCandidates(
      draws,
      params({ strategies: ["hot", "omission", "random"], constraints: ["sum"] }),
      { seed: 555 },
    );

    const [hot, omission, random] = result.candidates;

    expect(hot?.strategy).toBe("hot");
    expect(hot?.explanation).not.toContain("策略：");
    expect(hot?.explanation).toContain("热号：");
    expect(hot?.explanation).toContain("冷号：");
    expect(hot?.explanation).not.toContain("遗漏：");

    expect(omission?.strategy).toBe("omission");
    expect(omission?.explanation).toContain("遗漏：");
    expect(omission?.explanation).not.toContain("热号：");

    expect(random?.strategy).toBe("random");
    expect(random?.explanation).not.toContain("热号：");
    expect(random?.explanation).not.toContain("遗漏：");
  });

  it("reports selected constraints with values matching the numbers", () => {
    const selected = params({
      strategies: ["random"],
      constraints: ["sum", "odd-even", "big-small", "zones"],
      displayMetrics: ["consecutive-repeat"],
    });
    const result = generateCandidates(draws, selected, { seed: 666 });
    const candidate = result.candidates[0]!;
    const numbers = candidate.reds.map(Number);
    const sum = numbers.reduce((total, number) => total + number, 0);
    const odd = numbers.filter((number) => number % 2 === 1).length;
    const big = numbers.filter((number) => number >= 17).length;
    const zones = [
      numbers.filter((number) => number <= 11).length,
      numbers.filter((number) => number >= 12 && number <= 22).length,
      numbers.filter((number) => number >= 23).length,
    ];

    expect(candidate.explanation).toContain(`和值：${sum}`);
    expect(candidate.explanation).toContain(`奇偶：${odd}:${6 - odd}`);
    expect(candidate.explanation).toContain(`大小：${big}:${6 - big}`);
    expect(candidate.explanation).toContain(
      `三区：${zones[0]}:${zones[1]}:${zones[2]}`,
    );
    expect(candidate.explanation).toContain("连号：");
    expect(candidate.explanation).toContain("重号：");
  });

  it("does not show display metrics unless selected", () => {
    const result = generateCandidates(
      draws,
      params({ strategies: ["random"], displayMetrics: [] }),
      { seed: 667 },
    );

    expect(result.candidates[0]?.explanation).not.toContain("连号：");
  });
});
