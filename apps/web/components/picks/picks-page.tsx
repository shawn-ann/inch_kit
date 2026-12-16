"use client";

import { useState } from "react";
import Link from "next/link";
import type { PickRecordWithResult } from "@/lib/db/picks";
import { formatUpdatedAt } from "@/lib/page-data";
import { LotteryTabs } from "../lottery-tabs";
import { PickCard } from "./pick-card";

export function PicksPage({
  initialPicks,
  lastUpdated,
  syncError,
}: {
  initialPicks: PickRecordWithResult[];
  lastUpdated: number | null;
  syncError: string | null;
}) {
  const [picks, setPicks] = useState(initialPicks);
  const [error, setError] = useState<string | null>(null);
  const formattedUpdatedAt = formatUpdatedAt(lastUpdated);

  async function handleDelete(id: number) {
    setError(null);

    try {
      const response = await fetch(`/api/picks?id=${id}`, {
        method: "DELETE",
      });
      const payload = (await response.json()) as { deleted?: boolean };

      if (!response.ok || !payload.deleted) {
        setError("删除失败，请稍后重试");
        return;
      }

      setPicks((current) => current.filter((pick) => pick.id !== id));
    } catch {
      setError("网络异常，未能删除");
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col gap-3 px-4 pt-5 pb-24">
      <header className="px-1">
        <h1 className="text-lg font-extrabold tracking-tight text-[#0F172A]">
          我的选择
        </h1>
        <p className="text-[11px] text-[#94A3B8]">
          {formattedUpdatedAt
            ? `开奖数据更新于 ${formattedUpdatedAt}`
            : "暂无开奖数据更新时间"}
        </p>
      </header>

      {syncError ? (
        <p
          role="alert"
          className="rounded-xl bg-[#FFFBEB] px-3 py-2 text-[11px] text-[#B45309]"
        >
          开奖数据同步失败（{syncError}），当前展示已有缓存结果
        </p>
      ) : null}

      {error ? (
        <p
          role="alert"
          className="rounded-xl bg-[#FEF2F2] px-3 py-2 text-[11px] text-[#B91C1C]"
        >
          {error}
        </p>
      ) : null}

      {picks.length === 0 ? (
        <section className="rounded-[18px] bg-white p-6 text-center shadow-[0_6px_18px_rgba(15,23,42,0.05)]">
          <p className="text-sm font-semibold text-[#0F172A]">
            还没有保存的号码
          </p>
          <p className="mt-1 text-[11px] text-[#94A3B8]">
            去生成几组候选，选中的号码会出现在这里。
          </p>
          <Link
            href="/generate"
            className="mt-3 inline-flex rounded-xl bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white"
          >
            去生成
          </Link>
        </section>
      ) : (
        <div className="flex flex-col gap-2">
          {picks.map((pick) => (
            <PickCard key={pick.id} pick={pick} onDelete={handleDelete} />
          ))}
        </div>
      )}

      <LotteryTabs active="picks" />
    </main>
  );
}
