import { ALL_BLUE_NUMBERS, ALL_RED_NUMBERS } from "../constants";
import type {
  DimensionKey,
  GenerationParams,
  GenerationRange,
} from "./types";
import { GenerationValidationError } from "./types";

const VALID_RANGES: GenerationRange[] = [30, 50, 100];
const VALID_COUNTS = [3, 5, 10];
const VALID_DIMENSIONS: DimensionKey[] = [
  "hot-cold",
  "omission",
  "sum",
  "odd-even",
  "big-small",
  "zones",
  "consecutive-repeat",
];

export function validateGenerationParams(params: GenerationParams): void {
  if (!VALID_RANGES.includes(params.range)) {
    throw new GenerationValidationError("参考区间只能是 30、50 或 100 期");
  }

  if (!VALID_COUNTS.includes(params.count)) {
    throw new GenerationValidationError("候选组数只能是 3、5 或 10 组");
  }

  if (params.dimensions.length === 0) {
    throw new GenerationValidationError("至少选择一个评估维度");
  }

  if (new Set(params.dimensions).size !== params.dimensions.length) {
    throw new GenerationValidationError("评估维度不能重复");
  }

  for (const dimension of params.dimensions) {
    if (!VALID_DIMENSIONS.includes(dimension)) {
      throw new GenerationValidationError(`未知评估维度: ${dimension}`);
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
  dimensions: DimensionKey[],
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

  if (dimensions.includes("sum") && (sum < 80 || sum > 120)) {
    return false;
  }

  if (dimensions.includes("odd-even") && (odd < 2 || odd > 4)) {
    return false;
  }

  if (dimensions.includes("big-small") && (big < 2 || big > 4)) {
    return false;
  }

  if (
    dimensions.includes("zones") &&
    zones.some((count) => count < 1 || count > 3)
  ) {
    return false;
  }

  return true;
}
