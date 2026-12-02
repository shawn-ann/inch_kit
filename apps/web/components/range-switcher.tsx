"use client";

import type { StatsRange } from "@inchkit/core";

const OPTIONS: { value: StatsRange; label: string }[] = [
  { value: 30, label: "30期" },
  { value: 50, label: "50期" },
  { value: 100, label: "100期" },
  { value: "all", label: "全部" },
];

export function RangeSwitcher({
  value,
  onChange,
}: {
  value: StatsRange;
  onChange: (value: StatsRange) => void;
}) {
  return (
    <div
      role="group"
      aria-label="统计区间"
      className="flex gap-1.5 rounded-xl bg-[#E9EDF3] p-1"
    >
      {OPTIONS.map((option) => {
        const active = option.value === value;

        return (
          <button
            key={option.label}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.value)}
            className={`flex-1 rounded-[10px] py-2 text-xs transition ${
              active
                ? "bg-[#0F172A] font-semibold text-white"
                : "text-[#64748B]"
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
