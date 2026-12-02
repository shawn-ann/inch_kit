import { ALL_BLUE_NUMBERS, ALL_RED_NUMBERS } from "../constants";
import type { Draw } from "../types";
import type { GenerationStrategy, WeightedNumber } from "./types";

function countNumbers(
  draws: Draw[],
  numbers: string[],
  select: (draw: Draw) => string[],
): Map<string, number> {
  const counts = new Map(numbers.map((number) => [number, 0]));

  for (const draw of draws) {
    for (const number of select(draw)) {
      counts.set(number, (counts.get(number) ?? 0) + 1);
    }
  }

  return counts;
}

function omissionNumbers(
  draws: Draw[],
  numbers: string[],
  select: (draw: Draw) => string[],
): Map<string, number> {
  const omissions = new Map<string, number>();

  for (const number of numbers) {
    let lastIndex = -1;

    for (let index = draws.length - 1; index >= 0; index -= 1) {
      const draw = draws[index];
      if (draw && select(draw).includes(number)) {
        lastIndex = index;
        break;
      }
    }

    omissions.set(
      number,
      lastIndex === -1 ? draws.length : draws.length - 1 - lastIndex,
    );
  }

  return omissions;
}

function maxCount(counts: Map<string, number>): number {
  return Math.max(0, ...counts.values());
}

function buildWeights(
  numbers: string[],
  counts: Map<string, number>,
  omissions: Map<string, number>,
  strategy: GenerationStrategy,
): WeightedNumber[] {
  const maximum = maxCount(counts);

  return numbers.map((number) => {
    const count = counts.get(number) ?? 0;
    const omission = omissions.get(number) ?? 0;
    const hotWeight = 1 + count;
    const coldWeight = 1 + (maximum - count);
    const omissionWeight = 1 + omission;

    let weight = 1;
    if (strategy === "hot") {
      weight = hotWeight;
    } else if (strategy === "cold") {
      weight = coldWeight;
    } else if (strategy === "omission") {
      weight = omissionWeight;
    } else if (strategy === "balanced") {
      weight = Math.sqrt(hotWeight * omissionWeight);
    }

    return { number, weight };
  });
}

export function computeWeights(
  draws: Draw[],
  strategy: GenerationStrategy,
): { red: WeightedNumber[]; blue: WeightedNumber[] } {
  const redCounts = countNumbers(draws, ALL_RED_NUMBERS, (draw) => draw.reds);
  const blueCounts = countNumbers(draws, ALL_BLUE_NUMBERS, (draw) => [
    draw.blue,
  ]);
  const redOmissions = omissionNumbers(
    draws,
    ALL_RED_NUMBERS,
    (draw) => draw.reds,
  );
  const blueOmissions = omissionNumbers(draws, ALL_BLUE_NUMBERS, (draw) => [
    draw.blue,
  ]);

  return {
    red: buildWeights(ALL_RED_NUMBERS, redCounts, redOmissions, strategy),
    blue: buildWeights(ALL_BLUE_NUMBERS, blueCounts, blueOmissions, strategy),
  };
}
