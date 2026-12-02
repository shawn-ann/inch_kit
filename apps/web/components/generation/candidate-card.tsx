"use client";

import type { Candidate } from "@inchkit/core";
import { DrawBalls } from "../ball";

export function CandidateCard({
  candidate,
  selected,
  onToggle,
}: {
  candidate: Candidate;
  selected: boolean;
  onToggle: () => void;
}) {
  return (
    <article
      className={`relative rounded-[18px] bg-white p-4 shadow-[0_6px_18px_rgba(15,23,42,0.05)] transition ${
        selected ? "ring-2 ring-[#0F172A]" : ""
      }`}
    >
      <button
        type="button"
        role="checkbox"
        aria-checked={selected}
        aria-label="选择此候选"
        onClick={onToggle}
        className={`absolute top-3 right-3 flex h-5 w-5 items-center justify-center rounded-full border text-[10px] ${
          selected
            ? "border-[#0F172A] bg-[#0F172A] text-white"
            : "border-[#CBD5E1] text-transparent"
        }`}
      >
        ✓
      </button>

      <div className="mb-2 flex items-center gap-2">
        <span className="rounded-full bg-[#F1F5F9] px-2 py-0.5 text-[10px] font-semibold text-[#475569]">
          {candidate.strategyLabel}
        </span>
      </div>

      <DrawBalls reds={candidate.reds} blue={candidate.blue} />

      <p className="mt-3 text-[11px] leading-relaxed text-[#64748B]">
        {candidate.explanation}
      </p>
    </article>
  );
}
