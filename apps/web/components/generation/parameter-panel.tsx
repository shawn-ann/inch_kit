"use client";

import type {
  DimensionKey,
  GenerationParams,
  GenerationRange,
} from "@inchkit/core";

const RANGES: GenerationRange[] = [30, 50, 100];
const COUNTS: (3 | 5 | 10)[] = [3, 5, 10];

const DIMENSIONS: { key: DimensionKey; label: string }[] = [
  { key: "hot-cold", label: "冷热" },
  { key: "omission", label: "遗漏" },
  { key: "sum", label: "和值" },
  { key: "odd-even", label: "奇偶" },
  { key: "big-small", label: "大小" },
  { key: "zones", label: "三区" },
  { key: "consecutive-repeat", label: "连号/重号" },
];

function toggleDimension(
  dimensions: DimensionKey[],
  key: DimensionKey,
): DimensionKey[] {
  return dimensions.includes(key)
    ? dimensions.filter((dimension) => dimension !== key)
    : [...dimensions, key];
}

export function ParameterPanel({
  params,
  onChange,
  onGenerate,
  loading,
}: {
  params: GenerationParams;
  onChange: (next: GenerationParams) => void;
  onGenerate: () => void;
  loading: boolean;
}) {
  return (
    <section className="rounded-[18px] bg-white p-4 shadow-[0_6px_18px_rgba(15,23,42,0.05)]">
      <p className="mb-2 text-[10px] font-semibold text-[#64748B]">参考区间</p>
      <div className="mb-3 flex gap-1.5 rounded-xl bg-[#E9EDF3] p-1">
        {RANGES.map((range) => (
          <button
            key={range}
            type="button"
            aria-pressed={params.range === range}
            onClick={() => onChange({ ...params, range })}
            className={`flex-1 rounded-[9px] py-2 text-xs transition ${
              params.range === range
                ? "bg-[#0F172A] font-semibold text-white"
                : "text-[#64748B]"
            }`}
          >
            {range}期
          </button>
        ))}
      </div>

      <p className="mb-2 text-[10px] font-semibold text-[#64748B]">候选组数</p>
      <div className="mb-3 flex gap-1.5 rounded-xl bg-[#E9EDF3] p-1">
        {COUNTS.map((count) => (
          <button
            key={count}
            type="button"
            aria-pressed={params.count === count}
            onClick={() => onChange({ ...params, count })}
            className={`flex-1 rounded-[9px] py-2 text-xs transition ${
              params.count === count
                ? "bg-[#0F172A] font-semibold text-white"
                : "text-[#64748B]"
            }`}
          >
            {count}组
          </button>
        ))}
      </div>

      <p className="mb-2 text-[10px] font-semibold text-[#64748B]">评估维度</p>
      <div className="mb-4 flex flex-wrap gap-1.5">
        {DIMENSIONS.map((dimension) => {
          const active = params.dimensions.includes(dimension.key);

          return (
            <button
              key={dimension.key}
              type="button"
              aria-pressed={active}
              onClick={() =>
                onChange({
                  ...params,
                  dimensions: toggleDimension(params.dimensions, dimension.key),
                })
              }
              className={`rounded-full border px-3 py-1.5 text-[11px] transition ${
                active
                  ? "border-[#BFDBFE] bg-[#EFF6FF] font-semibold text-[#1D4ED8]"
                  : "border-transparent bg-[#F1F5F9] text-[#64748B]"
              }`}
            >
              {dimension.label}
            </button>
          );
        })}
      </div>

      <button
        type="button"
        onClick={onGenerate}
        disabled={loading || params.dimensions.length === 0}
        className="w-full rounded-xl bg-[#0F172A] py-3 text-xs font-bold text-white disabled:opacity-60"
      >
        {loading ? "生成中…" : `重新生成 ${params.count} 组`}
      </button>
    </section>
  );
}
