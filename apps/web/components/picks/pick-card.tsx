"use client";

import {
  PRIZE_LEVEL_LABELS,
  STRATEGY_LABELS,
  type GenerationStrategy,
} from "@inchkit/core";
import type { PickRecordWithResult } from "@/lib/db/picks";
import { DrawBalls } from "../ball";

function strategyLabel(strategy: string): string {
  return STRATEGY_LABELS[strategy as GenerationStrategy] ?? strategy;
}

function formatTime(timestamp: number): string {
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(timestamp));
}

export function PickCard({
  pick,
  onDelete,
}: {
  pick: PickRecordWithResult;
  onDelete: (id: number) => void;
}) {
  const { result } = pick;

  function handleDelete() {
    if (window.confirm("确定删除这条号码记录吗？")) {
      onDelete(pick.id);
    }
  }

  const level = result.status === "settled" ? result.match.level : null;
  const levelLabel = level !== null ? PRIZE_LEVEL_LABELS[level] : null;

  return (
    <article className="rounded-[18px] bg-white p-4 shadow-[0_6px_18px_rgba(15,23,42,0.05)]">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-[#F1F5F9] px-2 py-0.5 text-[10px] font-semibold text-[#475569]">
            {strategyLabel(pick.strategy)}
          </span>
          <span className="text-[10px] text-[#94A3B8]">
            近 {pick.referenceRange} 期
          </span>
        </div>
        {result.status === "pending" ? (
          <span className="rounded-full bg-[#FFFBEB] px-2 py-0.5 text-[10px] font-semibold text-[#B45309]">
            待开奖
          </span>
        ) : null}
        {result.status === "settled" ? (
          <span
            className={
              levelLabel
                ? "rounded-full bg-[#FEF2F2] px-2 py-0.5 text-[10px] font-semibold text-[#B91C1C]"
                : "rounded-full bg-[#F1F5F9] px-2 py-0.5 text-[10px] font-semibold text-[#475569]"
            }
          >
            {levelLabel ?? "未中奖"}
          </span>
        ) : null}
      </div>

      <p className="mb-2 text-[10px] text-[#94A3B8]">
        {pick.targetIssue ? `目标期号 ${pick.targetIssue}` : "目标期号未指定"}
      </p>

      <DrawBalls
        reds={pick.reds}
        blue={pick.blue}
        matchedReds={result.status === "settled" ? result.match.redHits : undefined}
        blueMatched={result.status === "settled" ? result.match.blueHit : false}
      />

      {result.status === "settled" ? (
        <>
          <p className="mt-3 text-[11px] font-semibold text-[#0F172A]">
            {levelLabel
              ? `命中 ${result.match.redHitCount} 红 + ${result.match.blueHit ? 1 : 0} 蓝 · ${levelLabel}`
              : `命中 ${result.match.redHitCount} 红，${result.match.blueHit ? "蓝球命中" : "蓝球未命中"}`}
          </p>
          <div className="mt-3 rounded-xl bg-[#F8FAFC] p-3">
            <div className="mb-2 flex items-center justify-between gap-2 text-[10px] text-[#64748B]">
              <span className="font-semibold text-[#475569]">开奖号码</span>
              <span>{result.draw.issue}</span>
              <span>{result.draw.drawDate}</span>
            </div>
            <DrawBalls reds={result.draw.reds} blue={result.draw.blue} />
          </div>
        </>
      ) : null}

      <p className="mt-3 text-[11px] leading-relaxed text-[#64748B]">
        {pick.explanation}
      </p>

      <div className="mt-3 flex items-center justify-between border-t border-[#F1F5F9] pt-2">
        <span className="text-[10px] text-[#94A3B8]">
          {formatTime(pick.selectedAt)} 选择
        </span>
        <button
          type="button"
          onClick={handleDelete}
          className="text-[11px] font-medium text-[#B91C1C]"
        >
          删除
        </button>
      </div>
    </article>
  );
}
