import type { Draw, NumberCount, Omission } from "../types";

export type GenerationStrategy =
  | "hot"
  | "cold"
  | "omission"
  | "balanced"
  | "random";

export type ConstraintKey = "sum" | "odd-even" | "big-small" | "zones";

export type DisplayMetric = "consecutive-repeat";

export type GenerationRange = 30 | 50 | 100;

export type GenerationParams = {
  range: GenerationRange;
  count: 3 | 5 | 10;
  strategies: GenerationStrategy[];
  constraints: ConstraintKey[];
  displayMetrics: DisplayMetric[];
};

export type WeightedNumber = {
  number: string;
  weight: number;
};

export type CandidateMetrics = {
  hotCold?: { red: NumberCount[]; blue: NumberCount[] };
  omissions?: { red: Omission[]; blue: Omission[] };
  sum?: number;
  oddEven?: { odd: number; even: number };
  bigSmall?: { big: number; small: number };
  zones?: [number, number, number];
  consecutiveRepeat?: { consecutive: number; repeat: number };
};

export type Candidate = {
  reds: string[];
  blue: string;
  strategy: GenerationStrategy;
  strategyLabel: string;
  metrics: CandidateMetrics;
  explanation: string;
};

export type GenerationResult = {
  candidates: Candidate[];
  seed: number;
};

export type GenerationOptions = {
  seed?: number;
  rng?: () => number;
  maxAttemptsPerCandidate?: number;
};

export const STRATEGY_LABELS: Record<GenerationStrategy, string> = {
  hot: "热号型",
  cold: "冷号型",
  omission: "遗漏型",
  balanced: "均衡型",
  random: "随机对照",
};

export class GenerationValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GenerationValidationError";
  }
}

export class GenerationImpossibleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GenerationImpossibleError";
  }
}

export type GeneratedDrawInput = Draw;
