import {
  ALL_BLUE_NUMBERS,
  ALL_RED_NUMBERS,
  BIG_SMALL_SPLIT,
  ZONES,
} from "./constants";
import type {
  BigSmallPoint,
  ConsecutiveRepeatPoint,
  Draw,
  NumberCount,
  OddEvenPoint,
  Omission,
  StatsPayload,
  StatsRange,
  SumPoint,
  ZonePoint,
} from "./types";

export function getDrawsForRange(draws: Draw[], range: StatsRange): Draw[] {
  if (range === "all") {
    return [...draws];
  }

  return draws.slice(Math.max(0, draws.length - range));
}

function countOccurrences(
  numbers: string[],
  draws: Draw[],
  select: (draw: Draw) => string[],
): NumberCount[] {
  const counts = new Map(numbers.map((number) => [number, 0]));

  for (const draw of draws) {
    for (const number of select(draw)) {
      counts.set(number, (counts.get(number) ?? 0) + 1);
    }
  }

  return numbers.map((number) => ({
    number,
    count: counts.get(number) ?? 0,
  }));
}

function computeRedHotCold(draws: Draw[]): NumberCount[] {
  return countOccurrences(ALL_RED_NUMBERS, draws, (draw) => draw.reds);
}

function computeBlueHotCold(draws: Draw[]): NumberCount[] {
  return countOccurrences(ALL_BLUE_NUMBERS, draws, (draw) => [draw.blue]);
}

export function computeHotCold(draws: Draw[]): {
  red: NumberCount[];
  blue: NumberCount[];
} {
  return {
    red: computeRedHotCold(draws),
    blue: computeBlueHotCold(draws),
  };
}

function computeValueOmissions(
  numbers: string[],
  draws: Draw[],
  select: (draw: Draw) => string[],
): Omission[] {
  return numbers.map((number) => {
    let lastIndex = -1;

    for (let index = draws.length - 1; index >= 0; index -= 1) {
      const draw = draws[index];
      if (draw && select(draw).includes(number)) {
        lastIndex = index;
        break;
      }
    }

    return {
      number,
      value: lastIndex === -1 ? draws.length : draws.length - 1 - lastIndex,
    };
  });
}

export function computeOmissions(draws: Draw[]): {
  red: Omission[];
  blue: Omission[];
} {
  return {
    red: computeValueOmissions(ALL_RED_NUMBERS, draws, (draw) => draw.reds),
    blue: computeValueOmissions(ALL_BLUE_NUMBERS, draws, (draw) => [draw.blue]),
  };
}

export function computeSumTrend(draws: Draw[]): SumPoint[] {
  return draws.map((draw) => ({
    issue: draw.issue,
    value: draw.reds.reduce((sum, number) => sum + Number(number), 0),
  }));
}

export function computeOddEven(draws: Draw[]): OddEvenPoint[] {
  return draws.map((draw) => {
    const odd = draw.reds.filter((number) => Number(number) % 2 === 1).length;

    return {
      issue: draw.issue,
      odd,
      even: draw.reds.length - odd,
    };
  });
}

export function computeBigSmall(draws: Draw[]): BigSmallPoint[] {
  return draws.map((draw) => {
    const big = draw.reds.filter(
      (number) => Number(number) >= BIG_SMALL_SPLIT,
    ).length;

    return {
      issue: draw.issue,
      big,
      small: draw.reds.length - big,
    };
  });
}

export function computeZoneDistribution(draws: Draw[]): ZonePoint[] {
  return draws.map((draw) => {
    const zones: [number, number, number] = [0, 0, 0];

    for (const raw of draw.reds) {
      const number = Number(raw);
      if (number <= ZONES[0][1]) {
        zones[0] += 1;
      } else if (number <= ZONES[1][1]) {
        zones[1] += 1;
      } else {
        zones[2] += 1;
      }
    }

    return { issue: draw.issue, zones };
  });
}

export function computeConsecutiveRepeat(
  draws: Draw[],
  previous?: Draw,
): ConsecutiveRepeatPoint[] {
  return draws.map((draw, index) => {
    const numbers = draw.reds.map(Number).sort((a, b) => a - b);
    let consecutive = 0;

    for (let position = 1; position < numbers.length; position += 1) {
      const current = numbers[position];
      const last = numbers[position - 1];
      if (current !== undefined && last !== undefined && current - last === 1) {
        consecutive += 1;
      }
    }

    const prior = index > 0 ? draws[index - 1] : previous;
    const repeat = prior
      ? draw.reds.filter((number) => prior.reds.includes(number)).length
      : 0;

    return { issue: draw.issue, consecutive, repeat };
  });
}

export function computeStats(draws: Draw[], range: StatsRange): StatsPayload {
  const selected = getDrawsForRange(draws, range);
  const startIndex = draws.length - selected.length;
  const previous = startIndex > 0 ? draws[startIndex - 1] : undefined;

  return {
    range: range === "all" ? selected.length : range,
    hotCold: computeHotCold(selected),
    omissions: computeOmissions(selected),
    sums: computeSumTrend(selected),
    oddEven: computeOddEven(selected),
    bigSmall: computeBigSmall(selected),
    zones: computeZoneDistribution(selected),
    consecutiveRepeat: computeConsecutiveRepeat(selected, previous),
  };
}
