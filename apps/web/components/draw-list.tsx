"use client";

import type { Draw } from "@inchkit/core";
import { DrawRow } from "./draw-row";

export function DrawList({
  draws,
  onLoadMore,
  hasMore,
}: {
  draws: Draw[];
  onLoadMore: () => void;
  hasMore: boolean;
}) {
  return (
    <section aria-label="历史开奖">
      <h2 className="mb-2 px-1 text-sm font-semibold text-[#0F172A]">
        历史开奖
      </h2>
      <ul className="rounded-[18px] bg-white px-4 shadow-[0_6px_18px_rgba(15,23,42,0.05)]">
        {draws.map((draw) => (
          <DrawRow key={draw.issue} draw={draw} />
        ))}
      </ul>
      {hasMore ? (
        <button
          type="button"
          onClick={onLoadMore}
          className="mt-3 w-full rounded-xl bg-white py-3 text-xs font-semibold text-[#0F172A] shadow-[0_6px_18px_rgba(15,23,42,0.05)] transition active:scale-[0.99]"
        >
          加载更多
        </button>
      ) : null}
    </section>
  );
}
