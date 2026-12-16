export type PrizeLevel = 1 | 2 | 3 | 4 | 5 | 6;

export type WinningNumbers = {
  reds: string[];
  blue: string;
};

export type DrawMatch = {
  level: PrizeLevel | null;
  redHits: string[];
  redHitCount: number;
  blueHit: boolean;
};

export const PRIZE_LEVEL_LABELS: Record<PrizeLevel, string> = {
  1: "一等奖",
  2: "二等奖",
  3: "三等奖",
  4: "四等奖",
  5: "五等奖",
  6: "六等奖",
};

function resolveLevel(redHitCount: number, blueHit: boolean): PrizeLevel | null {
  if (redHitCount === 6) {
    return blueHit ? 1 : 2;
  }

  if (redHitCount === 5) {
    return blueHit ? 3 : 4;
  }

  if (redHitCount === 4) {
    return blueHit ? 4 : 5;
  }

  if (redHitCount === 3) {
    return blueHit ? 5 : null;
  }

  if (blueHit) {
    return 6;
  }

  return null;
}

export function judgeDraw(
  pick: WinningNumbers,
  draw: WinningNumbers,
): DrawMatch {
  const drawReds = new Set(draw.reds);
  const redHits = pick.reds
    .filter((red) => drawReds.has(red))
    .sort((a, b) => a.localeCompare(b));
  const blueHit = pick.blue === draw.blue;

  return {
    level: resolveLevel(redHits.length, blueHit),
    redHits,
    redHitCount: redHits.length,
    blueHit,
  };
}
