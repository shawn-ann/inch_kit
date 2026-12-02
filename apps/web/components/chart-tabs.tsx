"use client";

import type { ChartKind } from "@/lib/chart-options";

const TABS: { value: ChartKind; label: string }[] = [
  { value: "hot-cold", label: "冷热" },
  { value: "omission", label: "遗漏" },
  { value: "sum", label: "和值" },
  { value: "odd-even", label: "奇偶" },
  { value: "big-small", label: "大小" },
  { value: "zones", label: "三区" },
  { value: "consecutive-repeat", label: "连号/重号" },
];

export function ChartTabs({
  value,
  onChange,
}: {
  value: ChartKind;
  onChange: (kind: ChartKind) => void;
}) {
  return (
    <div
      role="tablist"
      aria-label="图表类型"
      className="flex flex-wrap gap-1.5"
    >
      {TABS.map((tab) => {
        const active = tab.value === value;

        return (
          <button
            key={tab.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(tab.value)}
            className={`rounded-full px-3 py-1.5 text-[11px] transition ${
              active
                ? "bg-[#0F172A] font-semibold text-white"
                : "bg-white text-[#64748B]"
            }`}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
