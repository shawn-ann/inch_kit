export const RED_MIN = 1;
export const RED_MAX = 33;
export const BLUE_MIN = 1;
export const BLUE_MAX = 16;
export const RED_COUNT = 6;

export const BIG_SMALL_SPLIT = 17;

export const ZONES = [
  [1, 11],
  [12, 22],
  [23, 33],
] as const;

export function formatNumber(value: number): string {
  return String(value).padStart(2, "0");
}

export const ALL_RED_NUMBERS: string[] = Array.from(
  { length: RED_MAX - RED_MIN + 1 },
  (_, index) => formatNumber(RED_MIN + index),
);

export const ALL_BLUE_NUMBERS: string[] = Array.from(
  { length: BLUE_MAX - BLUE_MIN + 1 },
  (_, index) => formatNumber(BLUE_MIN + index),
);
