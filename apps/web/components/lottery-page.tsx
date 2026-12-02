"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { Draw, StatsPayload, StatsRange } from "@inchkit/core";
import type { ChartKind } from "@/lib/chart-options";
import { formatUpdatedAt } from "@/lib/page-data";
import { ChartPanel } from "./charts/chart-panel";
import { ChartTabs } from "./chart-tabs";
import { DrawList } from "./draw-list";
import { LatestDraw } from "./latest-draw";
import { RangeSwitcher } from "./range-switcher";

type LotteryPageProps = {
  initialDraws: Draw[];
  initialStats: StatsPayload;
  lastUpdated: number | null;
  syncError: string | null;
  total: number;
};

export function LotteryPage({
  initialDraws,
  initialStats,
  lastUpdated,
  syncError: initialSyncError,
  total,
}: LotteryPageProps) {
  const router = useRouter();
  const [draws, setDraws] = useState(initialDraws);
  const [stats, setStats] = useState(initialStats);
  const [range, setRange] = useState<StatsRange>(30);
  const [kind, setKind] = useState<ChartKind>("hot-cold");
  const [hasMore, setHasMore] = useState(initialDraws.length < total);
  const [chartLoading, setChartLoading] = useState(false);
  const [listLoading, setListLoading] = useState(false);
  const [chartError, setChartError] = useState<string | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [syncError, setSyncError] = useState(initialSyncError);
  const [syncing, setSyncing] = useState(false);
  const statsRequest = useRef(0);

  useEffect(() => {
    setDraws(initialDraws);
    setHasMore(initialDraws.length < total);
    setStats(initialStats);
    setRange(30);
    setSyncError(initialSyncError);
  }, [initialDraws, initialStats, initialSyncError, total]);

  async function handleRange(next: StatsRange) {
    const requestId = statsRequest.current + 1;
    statsRequest.current = requestId;
    setRange(next);
    setChartLoading(true);
    setChartError(null);

    try {
      const response = await fetch(`/api/stats?range=${next}`);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const payload = (await response.json()) as StatsPayload;
      if (requestId === statsRequest.current) {
        setStats(payload);
      }
    } catch {
      if (requestId === statsRequest.current) {
        setChartError("走势数据加载失败，请稍后重试");
      }
    } finally {
      if (requestId === statsRequest.current) {
        setChartLoading(false);
      }
    }
  }

  async function handleLoadMore() {
    const cursor = draws.at(-1)?.issue;
    if (!cursor || listLoading) {
      return;
    }

    setListLoading(true);
    setListError(null);

    try {
      const response = await fetch(
        `/api/draws?cursor=${encodeURIComponent(cursor)}&limit=30`,
      );
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const payload = (await response.json()) as {
        items: Draw[];
        nextCursor: string | null;
      };
      setDraws((current) => [...current, ...payload.items]);
      setHasMore(payload.nextCursor !== null);
    } catch {
      setListError("加载更多失败，请稍后重试");
    } finally {
      setListLoading(false);
    }
  }

  async function handleRetrySync() {
    if (syncing) {
      return;
    }

    setSyncing(true);
    setSyncError(null);

    try {
      const response = await fetch("/api/sync", { method: "POST" });
      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
      };

      if (!response.ok || !payload.ok) {
        setSyncError(payload.error ?? "同步失败，请稍后重试");
        return;
      }

      router.refresh();
    } catch {
      setSyncError("同步失败，请检查网络后重试");
    } finally {
      setSyncing(false);
    }
  }

  const updatedAt = formatUpdatedAt(lastUpdated);

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col gap-3 px-4 py-5">
      <header className="flex items-end justify-between gap-3 px-1">
        <div>
          <h1 className="text-lg font-extrabold tracking-tight text-[#0F172A]">
            InchKit
          </h1>
          <p className="text-[11px] text-[#94A3B8]">双色球 · 历史与走势</p>
        </div>
        <p className="text-right text-[10px] text-[#94A3B8]">
          {updatedAt ? `${updatedAt} 更新` : "尚未同步"}
        </p>
      </header>

      {syncError ? (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 rounded-xl bg-[#FEF2F2] px-3 py-2 text-[11px] text-[#B91C1C]"
        >
          <span>同步失败，当前展示缓存数据</span>
          <button
            type="button"
            onClick={handleRetrySync}
            disabled={syncing}
            className="shrink-0 rounded-lg bg-white px-2.5 py-1 font-semibold disabled:opacity-60"
          >
            {syncing ? "同步中…" : "重试"}
          </button>
        </div>
      ) : null}

      {draws[0] ? (
        <LatestDraw draw={draws[0]} />
      ) : (
        <section className="rounded-[18px] bg-white p-6 text-center shadow-[0_6px_18px_rgba(15,23,42,0.05)]">
          <p className="text-sm font-semibold text-[#0F172A]">还没有开奖数据</p>
          <p className="mt-1 text-[11px] text-[#94A3B8]">
            可能是首次同步失败，请重试。
          </p>
          <button
            type="button"
            onClick={handleRetrySync}
            disabled={syncing}
            className="mt-3 rounded-xl bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white disabled:opacity-60"
          >
            {syncing ? "同步中…" : "重新同步"}
          </button>
        </section>
      )}

      <section className="rounded-[18px] bg-white p-4 shadow-[0_6px_18px_rgba(15,23,42,0.05)]">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#0F172A]">走势</h2>
          {chartLoading ? (
            <span className="text-[10px] text-[#94A3B8]">加载中…</span>
          ) : null}
        </div>
        <RangeSwitcher value={range} onChange={handleRange} />
        <div className="mt-3">
          <ChartTabs value={kind} onChange={setKind} />
        </div>
        <div className="mt-2">
          <ChartPanel kind={kind} stats={stats} />
        </div>
        {chartError ? (
          <p role="alert" className="mt-2 text-[11px] text-[#B91C1C]">
            {chartError}
          </p>
        ) : null}
      </section>

      <DrawList
        draws={draws}
        onLoadMore={handleLoadMore}
        hasMore={hasMore}
      />
      {listLoading ? (
        <p className="text-center text-[11px] text-[#94A3B8]">加载中…</p>
      ) : null}
      {listError ? (
        <p role="alert" className="text-center text-[11px] text-[#B91C1C]">
          {listError}
        </p>
      ) : null}
    </main>
  );
}
