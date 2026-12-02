import type { Draw, NumberCount, Omission } from "../types";
import {
  STRATEGY_LABELS,
  type Candidate,
  type CandidateMetrics,
  type GenerationParams,
  type GenerationStrategy,
} from "./types";

function findCount(
  items: NumberCount[] | undefined,
  number: string,
): number {
  return items?.find((item) => item.number === number)?.count ?? 0;
}

function findOmission(
  items: Omission[] | undefined,
  number: string,
): number {
  return items?.find((item) => item.number === number)?.value ?? 0;
}

function usesHotCold(strategy: GenerationStrategy): boolean {
  return strategy === "hot" || strategy === "cold" || strategy === "balanced";
}

function usesOmission(strategy: GenerationStrategy): boolean {
  return strategy === "omission" || strategy === "balanced";
}

export function buildExplanation(
  candidate: Pick<Candidate, "reds" | "blue" | "strategy">,
  metrics: CandidateMetrics,
  params: GenerationParams,
  draws: Draw[],
): string {
  const parts = [
    `策略：${STRATEGY_LABELS[candidate.strategy]}`,
    `参考近 ${draws.length} 期`,
  ];

  if (usesHotCold(candidate.strategy)) {
    const redEntries = candidate.reds
      .map((number) => ({
        number,
        count: findCount(metrics.hotCold?.red, number),
      }))
      .sort((a, b) => b.count - a.count);

    const hottest = redEntries.slice(0, 2);
    const coldest = redEntries.slice(-1);

    if (hottest.length > 0) {
      parts.push(
        `热号：${hottest
          .map((item) => `${item.number}(${item.count}次)`)
          .join("、")}`,
      );
    }
    if (coldest.length > 0) {
      parts.push(
        `冷号：${coldest
          .map((item) => `${item.number}(${item.count}次)`)
          .join("、")}`,
      );
    }

    parts.push(
      `蓝球：${candidate.blue}(${findCount(metrics.hotCold?.blue, candidate.blue)}次)`,
    );
  }

  if (usesOmission(candidate.strategy)) {
    const redEntries = candidate.reds
      .map((number) => ({
        number,
        value: findOmission(metrics.omissions?.red, number),
      }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 2);

    if (redEntries.length > 0) {
      parts.push(
        `遗漏：${redEntries
          .map((item) => `${item.number}(${item.value}期)`)
          .join("、")}`,
      );
    }

    parts.push(
      `蓝球遗漏：${candidate.blue}(${findOmission(metrics.omissions?.blue, candidate.blue)}期)`,
    );
  }

  if (params.constraints.includes("sum") && metrics.sum !== undefined) {
    parts.push(`和值：${metrics.sum}`);
  }

  if (params.constraints.includes("odd-even") && metrics.oddEven) {
    parts.push(`奇偶：${metrics.oddEven.odd}:${metrics.oddEven.even}`);
  }

  if (params.constraints.includes("big-small") && metrics.bigSmall) {
    parts.push(`大小：${metrics.bigSmall.big}:${metrics.bigSmall.small}`);
  }

  if (params.constraints.includes("zones") && metrics.zones) {
    parts.push(
      `三区：${metrics.zones[0]}:${metrics.zones[1]}:${metrics.zones[2]}`,
    );
  }

  if (
    params.displayMetrics.includes("consecutive-repeat") &&
    metrics.consecutiveRepeat
  ) {
    parts.push(
      `连号：${metrics.consecutiveRepeat.consecutive} · 重号：${metrics.consecutiveRepeat.repeat}`,
    );
  }

  return parts.join(" · ");
}
