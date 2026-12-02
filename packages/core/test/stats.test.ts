import { describe, expect, it } from "vitest";
import {
  computeBigSmall,
  computeConsecutiveRepeat,
  computeHotCold,
  computeOddEven,
  computeOmissions,
  computeStats,
  computeSumTrend,
  computeZoneDistribution,
  getDrawsForRange,
} from "../src/stats";
import type { Draw } from "../src/types";

const draws: Draw[] = [
  {
    issue: "2026001",
    drawDate: "2026-01-01",
    reds: ["01", "02", "03", "04", "05", "06"],
    blue: "01",
  },
  {
    issue: "2026002",
    drawDate: "2026-01-03",
    reds: ["02", "06", "07", "08", "09", "10"],
    blue: "02",
  },
  {
    issue: "2026003",
    drawDate: "2026-01-05",
    reds: ["06", "11", "12", "13", "14", "15"],
    blue: "03",
  },
  {
    issue: "2026004",
    drawDate: "2026-01-07",
    reds: ["06", "16", "17", "18", "19", "20"],
    blue: "04",
  },
];

describe("getDrawsForRange", () => {
  it("returns the last N draws", () => {
    const manyDraws: Draw[] = Array.from({ length: 31 }, (_, index) => ({
      ...draws[0]!,
      issue: `2026${String(index + 1).padStart(3, "0")}`,
    }));

    const result = getDrawsForRange(manyDraws, 30);

    expect(result).toHaveLength(30);
    expect(result[0]?.issue).toBe("2026002");
    expect(result.at(-1)?.issue).toBe("2026031");
  });

  it("returns everything for all", () => {
    expect(getDrawsForRange(draws, "all")).toHaveLength(4);
  });
});

describe("computeHotCold", () => {
  it("counts every red and blue number, including zeros", () => {
    const result = computeHotCold(draws);

    expect(result.red).toHaveLength(33);
    expect(result.red.find((item) => item.number === "06")?.count).toBe(4);
    expect(result.red.find((item) => item.number === "02")?.count).toBe(2);
    expect(result.red.find((item) => item.number === "33")?.count).toBe(0);

    expect(result.blue).toHaveLength(16);
    expect(result.blue.find((item) => item.number === "04")?.count).toBe(1);
    expect(result.blue.find((item) => item.number === "16")?.count).toBe(0);
  });
});

describe("computeOmissions", () => {
  it("counts draws since the last appearance", () => {
    const result = computeOmissions(draws);

    expect(result.red.find((item) => item.number === "06")?.value).toBe(0);
    expect(result.red.find((item) => item.number === "01")?.value).toBe(3);
    expect(result.red.find((item) => item.number === "33")?.value).toBe(4);

    expect(result.blue.find((item) => item.number === "01")?.value).toBe(3);
    expect(result.blue.find((item) => item.number === "04")?.value).toBe(0);
  });
});

describe("trend points", () => {
  it("computes red sums", () => {
    expect(computeSumTrend(draws).map((point) => point.value)).toEqual([
      21, 42, 71, 96,
    ]);
  });

  it("computes odd and even counts", () => {
    expect(computeOddEven(draws).map((point) => [point.odd, point.even])).toEqual([
      [3, 3],
      [2, 4],
      [3, 3],
      [2, 4],
    ]);
  });

  it("computes big and small counts", () => {
    expect(
      computeBigSmall(draws).map((point) => [point.big, point.small]),
    ).toEqual([
      [0, 6],
      [0, 6],
      [0, 6],
      [4, 2],
    ]);
  });

  it("computes the three-zone distribution", () => {
    expect(computeZoneDistribution(draws).map((point) => point.zones)).toEqual([
      [6, 0, 0],
      [6, 0, 0],
      [2, 4, 0],
      [1, 5, 0],
    ]);
  });

  it("computes consecutive pairs and repeated reds", () => {
    const result = computeConsecutiveRepeat(draws);

    expect(result.map((point) => point.consecutive)).toEqual([5, 4, 4, 4]);
    expect(result.map((point) => point.repeat)).toEqual([0, 2, 1, 1]);
  });
});

describe("range boundary", () => {
  it("compares the first selected draw with the draw before the range", () => {
    const boundary = computeConsecutiveRepeat(draws.slice(-2), draws[1]);

    expect(boundary.map((point) => point.repeat)).toEqual([1, 1]);
  });
});

describe("computeStats", () => {
  it("assembles a complete payload", () => {
    const stats = computeStats(draws, 30);

    expect(stats.range).toBe(30);
    expect(stats.hotCold.red).toHaveLength(33);
    expect(stats.sums).toHaveLength(4);
    expect(stats.consecutiveRepeat).toHaveLength(4);
  });

  it("handles an empty range", () => {
    const stats = computeStats([], 30);

    expect(stats.range).toBe(30);
    expect(stats.sums).toEqual([]);
    expect(stats.oddEven).toEqual([]);
    expect(stats.hotCold.red.every((item) => item.count === 0)).toBe(true);
    expect(stats.omissions.red.every((item) => item.value === 0)).toBe(true);
  });

  it("handles a single draw and all range", () => {
    const single = computeStats([draws[0]!], "all");

    expect(single.range).toBe(1);
    expect(single.sums).toEqual([{ issue: "2026001", value: 21 }]);
    expect(single.consecutiveRepeat).toEqual([
      { issue: "2026001", consecutive: 5, repeat: 0 },
    ]);
  });
});
