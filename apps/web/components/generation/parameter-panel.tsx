"use client";

import { useState, type ReactNode } from "react";
import { RuleHelpSheet } from "./rule-help-sheet";
import {
  STRATEGY_LABELS,
  type ConstraintKey,
  type DisplayMetric,
  type GenerationParams,
  type GenerationRange,
  type GenerationStrategy,
} from "@inchkit/core";

const RANGES: GenerationRange[] = [30, 50, 100];
const COUNTS: (3 | 5 | 10)[] = [3, 5, 10];
const STRATEGIES: GenerationStrategy[] = [
  "hot",
  "cold",
  "omission",
  "balanced",
  "random",
];

const CONSTRAINTS: { key: ConstraintKey; label: string }[] = [
  { key: "sum", label: "和值" },
  { key: "odd-even", label: "奇偶" },
  { key: "big-small", label: "大小" },
  { key: "zones", label: "三区" },
];

const DISPLAY_METRICS: { key: DisplayMetric; label: string }[] = [
  { key: "consecutive-repeat", label: "连号/重号" },
];

function toggle<T>(items: T[], item: T): T[] {
  return items.includes(item)
    ? items.filter((current) => current !== item)
    : [...items, item];
}

function Group({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <div className="mb-3">
      <p className="mb-1 text-[10px] font-semibold text-[#64748B]">{title}</p>
      <p className="mb-2 text-[9px] text-[#94A3B8]">{description}</p>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
}

function Chip({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`rounded-full border px-3 py-1.5 text-[11px] transition ${
        active
          ? "border-[#BFDBFE] bg-[#EFF6FF] font-semibold text-[#1D4ED8]"
          : "border-transparent bg-[#F1F5F9] text-[#64748B]"
      }`}
    >
      {label}
    </button>
  );
}

export function ParameterPanel({
  params,
  onChange,
  onGenerate,
  loading,
  expanded = true,
  onToggleExpanded = () => {},
}: {
  params: GenerationParams;
  onChange: (next: GenerationParams) => void;
  onGenerate: () => void;
  loading: boolean;
  expanded?: boolean;
  onToggleExpanded?: () => void;
}) {
  const [helpOpen, setHelpOpen] = useState(false);
  const constraintText =
    params.constraints.length === 0
      ? "无约束"
      : params.constraints
          .map(
            (key) =>
              CONSTRAINTS.find((constraint) => constraint.key === key)?.label ??
              key,
          )
          .join("、");

  if (!expanded) {
    return (
      <section className="rounded-[18px] bg-white p-4 shadow-[0_6px_18px_rgba(15,23,42,0.05)]">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-bold text-[#0F172A]">生成参数</p>
            <p className="mt-1 text-[10px] leading-relaxed text-[#64748B]">
              近 {params.range} 期 · {params.count} 组 ·{" "}
              {params.strategies.length} 策略 · {constraintText}
            </p>
          </div>
          <button
            type="button"
            onClick={onToggleExpanded}
            className="shrink-0 rounded-full bg-[#F1F5F9] px-2.5 py-1 text-[10px] font-medium text-[#64748B]"
          >
            展开 ▾
          </button>
        </div>
        <button
          type="button"
          onClick={onGenerate}
          disabled={loading || params.strategies.length === 0}
          className="mt-3 w-full rounded-xl bg-[#0F172A] py-3 text-xs font-bold text-white disabled:opacity-60"
        >
          {loading ? "生成中…" : `重新生成 ${params.count} 组`}
        </button>
      </section>
    );
  }

  return (
    <section className="rounded-[18px] bg-white p-4 shadow-[0_6px_18px_rgba(15,23,42,0.05)]">
      <div className="mb-3 flex items-center justify-between">
        <p className="text-xs font-bold text-[#0F172A]">生成参数</p>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setHelpOpen(true)}
            className="rounded-full bg-[#F1F5F9] px-2.5 py-1 text-[10px] font-medium text-[#64748B]"
          >
            规则说明 ?
          </button>
          <button
            type="button"
            onClick={onToggleExpanded}
            className="rounded-full bg-[#F1F5F9] px-2.5 py-1 text-[10px] font-medium text-[#64748B]"
          >
            收起 ▴
          </button>
        </div>
      </div>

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

      <Group
        title="生成策略"
        description="决定号码偏向哪种历史特征"
      >
        {STRATEGIES.map((strategy) => (
          <Chip
            key={strategy}
            label={STRATEGY_LABELS[strategy]}
            active={params.strategies.includes(strategy)}
            onClick={() =>
              onChange({
                ...params,
                strategies: toggle(params.strategies, strategy),
              })
            }
          />
        ))}
      </Group>

      <Group
        title="约束条件"
        description="所有候选都必须满足"
      >
        {CONSTRAINTS.map((constraint) => (
          <Chip
            key={constraint.key}
            label={constraint.label}
            active={params.constraints.includes(constraint.key)}
            onClick={() =>
              onChange({
                ...params,
                constraints: toggle(params.constraints, constraint.key),
              })
            }
          />
        ))}
      </Group>

      <Group
        title="展示指标"
        description="只影响说明，不参与生成或过滤"
      >
        {DISPLAY_METRICS.map((metric) => (
          <Chip
            key={metric.key}
            label={metric.label}
            active={params.displayMetrics.includes(metric.key)}
            onClick={() =>
              onChange({
                ...params,
                displayMetrics: toggle(params.displayMetrics, metric.key),
              })
            }
          />
        ))}
      </Group>

      <button
        type="button"
        onClick={onGenerate}
        disabled={loading || params.strategies.length === 0}
        className="w-full rounded-xl bg-[#0F172A] py-3 text-xs font-bold text-white disabled:opacity-60"
      >
        {loading ? "生成中…" : `重新生成 ${params.count} 组`}
      </button>
      {params.strategies.length === 0 ? (
        <p className="mt-2 text-center text-[10px] text-[#B91C1C]">
          至少选择一个生成策略
        </p>
      ) : null}

      <RuleHelpSheet
        open={helpOpen}
        range={params.range}
        onClose={() => setHelpOpen(false)}
      />
    </section>
  );
}
