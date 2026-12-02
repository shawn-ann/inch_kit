import { describe, expect, it } from "vitest";
import { computeStats, type Draw } from "@inchkit/core";
import type { EChartsOption } from "echarts";
import {
  buildChartOption,
  buildHotColdOption,
  buildOmissionOption,
  type ChartKind,
} from "./chart-options";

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

type SeriesLike = {
  type: string;
  data: unknown[];
  stack?: string;
};

function seriesOf(option: EChartsOption): SeriesLike[] {
  const series = option.series;
  if (!series) {
    return [];
  }
  return (Array.isArray(series) ? series : [series]) as SeriesLike[];
}

const stats = computeStats(draws, "all");

describe("buildChartOption", () => {
  it("builds a red hot-cold bar chart with 33 numbers", () => {
    const option = buildChartOption("hot-cold", stats);
    const series = seriesOf(option);

    expect(series).toHaveLength(1);
    expect(series[0]?.type).toBe("bar");
    expect(series[0]?.data).toHaveLength(33);
  });

  it("builds a blue hot-cold option with 16 numbers", () => {
    const option = buildHotColdOption(stats.hotCold.blue, "#2563EB", "蓝球");
    const series = seriesOf(option);

    expect(series[0]?.data).toHaveLength(16);
  });

  it("builds an omission bar chart with 33 numbers", () => {
    const series = seriesOf(buildChartOption("omission", stats));

    expect(series[0]?.type).toBe("bar");
    expect(series[0]?.data).toHaveLength(33);
  });

  it("builds a blue omission option with 16 numbers", () => {
    const series = seriesOf(
      buildOmissionOption(stats.omissions.blue, "#2563EB", "蓝球遗漏"),
    );

    expect(series[0]?.data).toHaveLength(16);
  });

  it("builds a sum line chart with one point per draw", () => {
    const series = seriesOf(buildChartOption("sum", stats));

    expect(series[0]?.type).toBe("line");
    expect(series[0]?.data).toHaveLength(4);
  });

  it("builds stacked odd-even bars", () => {
    const series = seriesOf(buildChartOption("odd-even", stats));

    expect(series.map((item) => item.type)).toEqual(["bar", "bar"]);
    expect(series.every((item) => item.stack === "total")).toBe(true);
    expect(series[0]?.data).toHaveLength(4);
  });

  it("builds stacked big-small bars", () => {
    const series = seriesOf(buildChartOption("big-small", stats));

    expect(series).toHaveLength(2);
    expect(series.every((item) => item.stack === "total")).toBe(true);
  });

  it("builds stacked zone bars with three series", () => {
    const series = seriesOf(buildChartOption("zones", stats));

    expect(series).toHaveLength(3);
    expect(series.every((item) => item.stack === "zones")).toBe(true);
  });

  it("builds consecutive and repeat lines", () => {
    const series = seriesOf(buildChartOption("consecutive-repeat", stats));

    expect(series.map((item) => item.type)).toEqual(["line", "line"]);
    expect(series[0]?.data).toHaveLength(4);
  });

  it("handles empty stats for every chart kind", () => {
    const empty = computeStats([], 30);
    const kinds: ChartKind[] = [
      "hot-cold",
      "omission",
      "sum",
      "odd-even",
      "big-small",
      "zones",
      "consecutive-repeat",
    ];

    for (const kind of kinds) {
      expect(() => buildChartOption(kind, empty)).not.toThrow();
    }
  });
});
