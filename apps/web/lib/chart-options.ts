import type { EChartsOption, SeriesOption } from "echarts";
import type { NumberCount, Omission, StatsPayload } from "@inchkit/core";

export type ChartKind =
  | "hot-cold"
  | "omission"
  | "sum"
  | "odd-even"
  | "big-small"
  | "zones"
  | "consecutive-repeat";

const TEXT = "#64748B";
const AXIS = "#94A3B8";
const LINE = "#E9EDF3";
const GRID_LINE = "#F1F5F9";
const RED = "#E11D48";
const BLUE = "#2563EB";
const SLATE = "#64748B";

function baseOption(): EChartsOption {
  return {
    animation: false,
    textStyle: { color: TEXT, fontSize: 10 },
    tooltip: { trigger: "axis" },
    grid: { top: 18, right: 8, bottom: 22, left: 30 },
  };
}

function categoryAxis(data: string[], interval: number | "auto" = "auto") {
  return {
    type: "category" as const,
    data,
    axisLabel: { color: AXIS, fontSize: 9, interval },
    axisLine: { lineStyle: { color: LINE } },
    axisTick: { show: false },
  };
}

function valueAxis() {
  return {
    type: "value" as const,
    splitLine: { lineStyle: { color: GRID_LINE } },
    axisLabel: { color: AXIS, fontSize: 9 },
  };
}

function numberBarOption(
  data: NumberCount[],
  color: string,
  name: string,
  interval: number | "auto",
): EChartsOption {
  return {
    ...baseOption(),
    xAxis: categoryAxis(
      data.map((item) => item.number),
      interval,
    ),
    yAxis: valueAxis(),
    series: [
      {
        type: "bar",
        name,
        data: data.map((item) => item.count),
        barMaxWidth: 10,
        itemStyle: { color, borderRadius: [3, 3, 0, 0] },
      },
    ],
  };
}

export function buildHotColdOption(
  data: NumberCount[],
  color: string,
  name: string,
): EChartsOption {
  return numberBarOption(data, color, name, data.length > 20 ? 2 : 1);
}

export function buildOmissionOption(
  data: Omission[],
  color: string,
  name: string,
): EChartsOption {
  return {
    ...baseOption(),
    xAxis: categoryAxis(
      data.map((item) => item.number),
      data.length > 20 ? 2 : 1,
    ),
    yAxis: valueAxis(),
    series: [
      {
        type: "bar",
        name,
        data: data.map((item) => item.value),
        barMaxWidth: 10,
        itemStyle: { color, borderRadius: [3, 3, 0, 0] },
      },
    ],
  };
}

function omissionOption(stats: StatsPayload): EChartsOption {
  return buildOmissionOption(stats.omissions.red, SLATE, "红球遗漏");
}

function sumOption(stats: StatsPayload): EChartsOption {
  return {
    ...baseOption(),
    xAxis: categoryAxis(stats.sums.map((item) => item.issue)),
    yAxis: valueAxis(),
    series: [
      {
        type: "line",
        name: "和值",
        data: stats.sums.map((item) => item.value),
        symbol: "none",
        lineStyle: { color: BLUE, width: 2 },
        areaStyle: { color: "rgba(37,99,235,0.08)" },
      },
    ],
  };
}

function stackedOption(
  kind: "odd-even" | "big-small" | "zones",
  stats: StatsPayload,
): EChartsOption {
  const issues =
    kind === "odd-even"
      ? stats.oddEven.map((item) => item.issue)
      : kind === "big-small"
        ? stats.bigSmall.map((item) => item.issue)
        : stats.zones.map((item) => item.issue);

  const series: SeriesOption[] =
    kind === "odd-even"
      ? [
          {
            type: "bar",
            name: "奇数",
            stack: "total",
            data: stats.oddEven.map((item) => item.odd),
            itemStyle: { color: RED },
            barMaxWidth: 16,
          },
          {
            type: "bar",
            name: "偶数",
            stack: "total",
            data: stats.oddEven.map((item) => item.even),
            itemStyle: { color: BLUE },
            barMaxWidth: 16,
          },
        ]
      : kind === "big-small"
        ? [
            {
              type: "bar",
              name: "大号",
              stack: "total",
              data: stats.bigSmall.map((item) => item.big),
              itemStyle: { color: BLUE },
              barMaxWidth: 16,
            },
            {
              type: "bar",
              name: "小号",
              stack: "total",
              data: stats.bigSmall.map((item) => item.small),
              itemStyle: { color: RED },
              barMaxWidth: 16,
            },
          ]
        : [
            {
              type: "bar",
              name: "一区",
              stack: "zones",
              data: stats.zones.map((item) => item.zones[0]),
              itemStyle: { color: RED },
              barMaxWidth: 16,
            },
            {
              type: "bar",
              name: "二区",
              stack: "zones",
              data: stats.zones.map((item) => item.zones[1]),
              itemStyle: { color: BLUE },
              barMaxWidth: 16,
            },
            {
              type: "bar",
              name: "三区",
              stack: "zones",
              data: stats.zones.map((item) => item.zones[2]),
              itemStyle: { color: SLATE },
              barMaxWidth: 16,
            },
          ];

  return {
    ...baseOption(),
    grid: { top: 32, right: 8, bottom: 22, left: 30 },
    legend: {
      top: 0,
      itemWidth: 8,
      itemHeight: 8,
      textStyle: { color: TEXT, fontSize: 9 },
    },
    xAxis: categoryAxis(issues),
    yAxis: valueAxis(),
    series,
  };
}

function consecutiveRepeatOption(stats: StatsPayload): EChartsOption {
  return {
    ...baseOption(),
    grid: { top: 32, right: 8, bottom: 22, left: 30 },
    legend: {
      top: 0,
      itemWidth: 8,
      itemHeight: 8,
      textStyle: { color: TEXT, fontSize: 9 },
    },
    xAxis: categoryAxis(
      stats.consecutiveRepeat.map((item) => item.issue),
    ),
    yAxis: valueAxis(),
    series: [
      {
        type: "line",
        name: "连号",
        data: stats.consecutiveRepeat.map((item) => item.consecutive),
        symbol: "circle",
        symbolSize: 3,
        lineStyle: { color: RED, width: 1.5 },
        itemStyle: { color: RED },
      },
      {
        type: "line",
        name: "重号",
        data: stats.consecutiveRepeat.map((item) => item.repeat),
        symbol: "circle",
        symbolSize: 3,
        lineStyle: { color: BLUE, width: 1.5 },
        itemStyle: { color: BLUE },
      },
    ],
  };
}

export function buildChartOption(
  kind: ChartKind,
  stats: StatsPayload,
): EChartsOption {
  switch (kind) {
    case "hot-cold":
      return buildHotColdOption(stats.hotCold.red, RED, "红球");
    case "omission":
      return omissionOption(stats);
    case "sum":
      return sumOption(stats);
    case "odd-even":
    case "big-small":
    case "zones":
      return stackedOption(kind, stats);
    case "consecutive-repeat":
      return consecutiveRepeatOption(stats);
  }
}
