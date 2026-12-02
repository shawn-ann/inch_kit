"use client";

import { useEffect, useRef } from "react";
import type { ECharts, EChartsOption } from "echarts";

export function EChart({
  option,
  height = 220,
}: {
  option: EChartsOption;
  height?: number;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<ECharts | null>(null);
  const optionRef = useRef(option);

  useEffect(() => {
    let disposed = false;
    const element = containerRef.current;
    if (!element) {
      return;
    }

    const onResize = () => {
      chartRef.current?.resize();
    };
    window.addEventListener("resize", onResize);

    void import("echarts").then((echarts) => {
      if (disposed) {
        return;
      }
      const chart = echarts.init(element);
      chartRef.current = chart;
      chart.setOption(optionRef.current);
    });

    return () => {
      disposed = true;
      window.removeEventListener("resize", onResize);
      chartRef.current?.dispose();
      chartRef.current = null;
    };
  }, []);

  useEffect(() => {
    optionRef.current = option;
    chartRef.current?.setOption(option, true);
  }, [option]);

  return <div ref={containerRef} style={{ height }} className="w-full" />;
}
