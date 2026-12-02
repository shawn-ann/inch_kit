"use client";

import type { StatsPayload } from "@inchkit/core";
import {
  buildChartOption,
  buildHotColdOption,
  type ChartKind,
} from "@/lib/chart-options";
import { EChart } from "./echart";

export function ChartPanel({
  kind,
  stats,
}: {
  kind: ChartKind;
  stats: StatsPayload;
}) {
  if (kind === "hot-cold") {
    return (
      <div className="space-y-3">
        <div>
          <p className="mb-1 text-[10px] font-medium text-[#94A3B8]">红球</p>
          <EChart
            option={buildHotColdOption(stats.hotCold.red, "#E11D48", "红球")}
          />
        </div>
        <div>
          <p className="mb-1 text-[10px] font-medium text-[#94A3B8]">蓝球</p>
          <EChart
            option={buildHotColdOption(stats.hotCold.blue, "#2563EB", "蓝球")}
          />
        </div>
      </div>
    );
  }

  return <EChart option={buildChartOption(kind, stats)} height={240} />;
}
