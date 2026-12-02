import { ALL_BLUE_NUMBERS, ALL_RED_NUMBERS } from "../constants";
import type {
  ConstraintKey,
  DisplayMetric,
  GenerationParams,
  GenerationRange,
  GenerationStrategy,
} from "./types";
import { GenerationValidationError } from "./types";

const VALID_RANGES: GenerationRange[] = [30, 50, 100];
const VALID_COUNTS = [3, 5, 10];
const VALID_STRATEGIES: GenerationStrategy[] = [
  "hot",
  "cold",
  "omission",
  "balanced",
  "random",
];
const VALID_CONSTRAINTS: ConstraintKey[] = [
  "sum",
  "odd-even",
  "big-small",
  "zones",
];
const VALID_DISPLAY_METRICS: DisplayMetric[] = ["consecutive-repeat"];

function hasDuplicates<T>(items: T[]): boolean {
  return new Set(items).size !== items.length;
}

export function validateGenerationParams(params: GenerationParams): void {
  if (!VALID_RANGES.includes(params.range)) {
    throw new GenerationValidationError("参考区间只能是 30、50 或 100 期");
  }

  if (!VALID_COUNTS.includes(params.count)) {
    throw new GenerationValidationError("候选组数只能是 3、5 或 10 组");
  }

  if (!Array.isArray(params.strategies) || params.strategies.length === 0) {
    throw new GenerationValidationError("至少选择一个生成策略");
  }

  if (hasDuplicates(params.strategies)) {
    throw new GenerationValidationError("生成策略不能重复");
  }

  for (const strategy of params.strategies) {
    if (!VALID_STRATEGIES.includes(strategy)) {
      throw new GenerationValidationError(`未知生成策略: ${strategy}`);
    }
  }

  if (hasDuplicates(params.constraints)) {
    throw new GenerationValidationError("约束条件不能重复");
  }

  for (const constraint of params.constraints) {
    if (!VALID_CONSTRAINTS.includes(constraint)) {
      throw new GenerationValidationError(`未知约束条件: ${constraint}`);
    }
  }

  if (hasDuplicates(params.displayMetrics)) {
    throw new GenerationValidationError("展示指标不能重复");
  }

  for (const metric of params.displayMetrics) {
    if (!VALID_DISPLAY_METRICS.includes(metric)) {
      throw new GenerationValidationError(`未知展示指标: ${metric}`);
    }
  }
}

export function isValidCandidateNumbers(
  reds: string[],
  blue: string,
): boolean {
  if (reds.length !== 6) {
    return false;
  }

  if (new Set(reds).size !== reds.length) {
    return false;
  }

  if (!reds.every((number) => ALL_RED_NUMBERS.includes(number))) {
    return false;
  }

  return ALL_BLUE_NUMBERS.includes(blue);
}

export function isCandidateValid(
  reds: string[],
  blue: string,
  constraints: ConstraintKey[],
): boolean {
  if (!isValidCandidateNumbers(reds, blue)) {
    return false;
  }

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

  if (constraints.includes("sum") && (sum < 80 || sum > 120)) {
    return false;
  }

  if (constraints.includes("odd-even") && (odd < 2 || odd > 4)) {
    return false;
  }

  if (constraints.includes("big-small") && (big < 2 || big > 4)) {
    return false;
  }

  if (
    constraints.includes("zones") &&
    zones.some((count) => count < 1 || count > 3)
  ) {
    return false;
  }

  return true;
}
