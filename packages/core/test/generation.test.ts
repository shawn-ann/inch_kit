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

function candidateKey(candidate: { reds: string[]; blue: string }): string {
  return `${candidate.reds.join(",")}|${candidate.blue}`;
}

describe("generateCandidates", () => {
  it("is deterministic for the same seed", () => {
    const first = generateCandidates(draws, DEFAULT_GENERATION_PARAMS, {
      seed: 123,
    });
    const second = generateCandidates(draws, DEFAULT_GENERATION_PARAMS, {
      seed: 123,
    });

    expect(first).toEqual(second);
  });

  it("generates five default candidates with the default strategy order", () => {
    const result = generateCandidates(draws, DEFAULT_GENERATION_PARAMS, {
      seed: 123,
    });

    expect(result.candidates).toHaveLength(5);
    expect(result.candidates.map((candidate) => candidate.strategy)).toEqual([
      "hot",
      "cold",
      "omission",
      "balanced",
      "random",
    ]);
  });

  it("keeps every candidate within the selected hard constraints", () => {
    const result = generateCandidates(draws, DEFAULT_GENERATION_PARAMS, {
      seed: 456,
    });

    for (const candidate of result.candidates) {
      expect(
        isCandidateValid(
          candidate.reds,
          candidate.blue,
          DEFAULT_GENERATION_PARAMS.dimensions,
        ),
      ).toBe(true);
    }
  });

  it("does not repeat candidates within one batch", () => {
    const result = generateCandidates(draws, DEFAULT_GENERATION_PARAMS, {
      seed: 789,
    });

    const keys = result.candidates.map(candidateKey);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("never repeats candidates when generating ten", () => {
    const result = generateCandidates(
      draws,
      { range: 50, count: 10, dimensions: ["hot-cold", "omission", "sum"] },
      { seed: 111 },
    );

    const keys = result.candidates.map(candidateKey);
    expect(keys).toHaveLength(10);
    expect(new Set(keys).size).toBe(10);
  });

  it("uses only the random strategy when only hard constraints are selected", () => {
    const params: GenerationParams = {
      range: 50,
      count: 5,
      dimensions: ["sum"],
    };

    const result = generateCandidates(draws, params, { seed: 222 });

    expect(
      result.candidates.every((candidate) => candidate.strategy === "random"),
    ).toBe(true);

    for (const candidate of result.candidates) {
      expect(isCandidateValid(candidate.reds, candidate.blue, ["sum"])).toBe(
        true,
      );
    }
  });

  it("uses hot/cold strategies only when the hot-cold dimension is selected", () => {
    const result = generateCandidates(
      draws,
      { range: 50, count: 5, dimensions: ["hot-cold"] },
      { seed: 223 },
    );

    expect(new Set(result.candidates.map((candidate) => candidate.strategy))).toEqual(
      new Set(["hot", "cold", "random"]),
    );
  });

  it("uses the omission strategy only when omission is selected", () => {
    const result = generateCandidates(
      draws,
      { range: 50, count: 5, dimensions: ["omission"] },
      { seed: 224 },
    );

    expect(
      new Set(result.candidates.map((candidate) => candidate.strategy)),
    ).toEqual(new Set(["omission", "random"]));
  });

  it("enforces odd-even only when selected", () => {
    const result = generateCandidates(
      draws,
      { range: 50, count: 5, dimensions: ["odd-even"] },
      { seed: 333 },
    );

    for (const candidate of result.candidates) {
      const odd = candidate.reds.filter((number) => Number(number) % 2 === 1)
        .length;
      expect(odd).toBeGreaterThanOrEqual(2);
      expect(odd).toBeLessThanOrEqual(4);
      expect(isCandidateValid(candidate.reds, candidate.blue, ["odd-even"])).toBe(
        true,
      );
    }
  });

  it("throws when the constraints cannot be satisfied", () => {
    expect(() =>
      generateCandidates(
        draws,
        { range: 50, count: 3, dimensions: ["sum"] },
        { rng: () => 0, maxAttemptsPerCandidate: 5 },
      ),
    ).toThrow(GenerationImpossibleError);
  });

  it("works with a short history and reports the actual period count", () => {
    const result = generateCandidates(
      draws.slice(0, 3),
      { range: 50, count: 3, dimensions: ["hot-cold", "omission", "sum"] },
      { seed: 444 },
    );

    expect(result.candidates).toHaveLength(3);
    expect(result.candidates[0]?.explanation).toContain("近 3 期");
  });

  it("throws GenerationValidationError for invalid params", () => {
    expect(() =>
      generateCandidates(draws, { range: 50, count: 5, dimensions: [] }),
    ).toThrow(GenerationValidationError);
  });
});

describe("candidate explanations", () => {
  it("only includes selected dimensions and uses actual metrics", () => {
    const result = generateCandidates(draws, DEFAULT_GENERATION_PARAMS, {
      seed: 555,
    });
    const candidate = result.candidates[0]!;
    const metrics = candidate.metrics;

    expect(candidate.explanation).toContain("热号型");
    expect(candidate.explanation).toContain("近 50 期");
    expect(candidate.explanation).toContain(`和值：${metrics.sum}`);

    const odd = candidate.reds.filter((number) => Number(number) % 2 === 1)
      .length;
    expect(candidate.explanation).not.toContain(`奇偶：${odd}:${6 - odd}`);
    expect(candidate.explanation).not.toContain("三区：");
  });

  it("reports all selected dimensions with values matching the numbers", () => {
    const params: GenerationParams = {
      range: 50,
      count: 5,
      dimensions: [
        "hot-cold",
        "omission",
        "sum",
        "odd-even",
        "big-small",
        "zones",
        "consecutive-repeat",
      ],
    };

    const result = generateCandidates(draws, params, { seed: 666 });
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
});
