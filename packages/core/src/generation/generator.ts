import { computeHotCold, computeOmissions } from "../stats";
import type { Draw } from "../types";
import { buildExplanation } from "./explanation";
import { createSeededRng } from "./random";
import { isCandidateValid, validateGenerationParams } from "./rules";
import {
  GenerationImpossibleError,
  STRATEGY_LABELS,
  type Candidate,
  type CandidateMetrics,
  type CandidateStrategy,
  type DimensionKey,
  type GenerationOptions,
  type GenerationParams,
  type GenerationResult,
  type WeightedNumber,
} from "./types";
import { computeWeights } from "./weights";

export const DEFAULT_GENERATION_PARAMS: GenerationParams = {
  range: 50,
  count: 5,
  dimensions: ["hot-cold", "omission", "sum"],
};

const DEFAULT_STRATEGIES: CandidateStrategy[] = [
  "hot",
  "cold",
  "omission",
  "balanced",
  "random",
];

function availableStrategies(
  dimensions: DimensionKey[],
): CandidateStrategy[] {
  const hasHotCold = dimensions.includes("hot-cold");
  const hasOmission = dimensions.includes("omission");

  return DEFAULT_STRATEGIES.filter((strategy) => {
    if (strategy === "hot" || strategy === "cold") {
      return hasHotCold;
    }
    if (strategy === "omission") {
      return hasOmission;
    }
    return true;
  });
}

function effectiveWeightStrategy(
  strategy: CandidateStrategy,
  dimensions: DimensionKey[],
): CandidateStrategy {
  const hasHotCold = dimensions.includes("hot-cold");
  const hasOmission = dimensions.includes("omission");

  if ((strategy === "hot" || strategy === "cold") && hasHotCold) {
    return strategy;
  }

  if (strategy === "omission" && hasOmission) {
    return "omission";
  }

  if (strategy === "balanced") {
    if (hasHotCold && hasOmission) {
      return "balanced";
    }
    if (hasHotCold) {
      return "hot";
    }
    if (hasOmission) {
      return "omission";
    }
  }

  return "random";
}

function weightedSample(
  weights: WeightedNumber[],
  count: number,
  rng: () => number,
): string[] {
  const pool = weights.map((item) => ({ ...item }));
  const result: string[] = [];

  for (let picked = 0; picked < count; picked += 1) {
    const total = pool.reduce((sum, item) => sum + item.weight, 0);
    if (total <= 0 || pool.length === 0) {
      break;
    }

    let target = rng() * total;
    let index = pool.length - 1;

    for (let position = 0; position < pool.length; position += 1) {
      target -= pool[position]!.weight;
      if (target < 0) {
        index = position;
        break;
      }
    }

    const [selected] = pool.splice(index, 1);
    if (selected) {
      result.push(selected.number);
    }
  }

  return result;
}

function consecutiveCount(reds: string[]): number {
  const numbers = reds.map(Number).sort((a, b) => a - b);
  let consecutive = 0;

  for (let index = 1; index < numbers.length; index += 1) {
    if (numbers[index]! - numbers[index - 1]! === 1) {
      consecutive += 1;
    }
  }

  return consecutive;
}

export function buildMetrics(
  reds: string[],
  blue: string,
  draws: Draw[],
): CandidateMetrics {
  const hotCold = computeHotCold(draws);
  const omissions = computeOmissions(draws);
  const numbers = reds.map(Number);
  const sum = numbers.reduce((total, number) => total + number, 0);
  const odd = numbers.filter((number) => number % 2 === 1).length;
  const big = numbers.filter((number) => number >= 17).length;
  const zones: [number, number, number] = [0, 0, 0];

  for (const number of numbers) {
    if (number <= 11) {
      zones[0] += 1;
    } else if (number <= 22) {
      zones[1] += 1;
    } else {
      zones[2] += 1;
    }
  }

  const previous = draws.at(-1);
  const repeat = previous
    ? reds.filter((number) => previous.reds.includes(number)).length
    : 0;

  return {
    hotCold,
    omissions,
    sum,
    oddEven: { odd, even: reds.length - odd },
    bigSmall: { big, small: reds.length - big },
    zones,
    consecutiveRepeat: { consecutive: consecutiveCount(reds), repeat },
  };
}

function generateOne(
  draws: Draw[],
  params: GenerationParams,
  strategy: CandidateStrategy,
  rng: () => number,
  seen: Set<string>,
  maxAttempts: number,
): Candidate {
  const weightStrategy = effectiveWeightStrategy(
    strategy,
    params.dimensions,
  );
  const weights = computeWeights(draws, weightStrategy);

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const reds = weightedSample(weights.red, 6, rng).sort(
      (a, b) => Number(a) - Number(b),
    );
    const blue = weightedSample(weights.blue, 1, rng)[0];

    if (!blue || reds.length !== 6) {
      continue;
    }

    if (!isCandidateValid(reds, blue, params.dimensions)) {
      continue;
    }

    const key = `${reds.join(",")}|${blue}`;
    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    const metrics = buildMetrics(reds, blue, draws);

    return {
      reds,
      blue,
      strategy,
      strategyLabel: STRATEGY_LABELS[strategy],
      metrics,
      explanation: buildExplanation(
        { reds, blue, strategy },
        metrics,
        params,
        draws,
      ),
    };
  }

  throw new GenerationImpossibleError(
    "当前规则下无法生成符合条件的号码，请减少约束",
  );
}

export function generateCandidates(
  draws: Draw[],
  params: GenerationParams,
  options: GenerationOptions = {},
): GenerationResult {
  validateGenerationParams(params);

  const seed = options.seed ?? 0;
  const rng = options.rng ?? createSeededRng(seed);
  const maxAttempts = options.maxAttemptsPerCandidate ?? 5000;
  const strategies = availableStrategies(params.dimensions);
  const seen = new Set<string>();
  const candidates: Candidate[] = [];
  const rangeDraws = getRangeDraws(draws, params);

  for (let index = 0; index < params.count; index += 1) {
    const strategy = strategies[index % strategies.length] ?? "random";
    candidates.push(
      generateOne(
        rangeDraws,
        params,
        strategy,
        rng,
        seen,
        maxAttempts,
      ),
    );
  }

  return { candidates, seed };
}

export function getRangeDraws(draws: Draw[], params: GenerationParams): Draw[] {
  return draws.slice(Math.max(0, draws.length - params.range));
}
