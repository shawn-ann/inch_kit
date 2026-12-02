import type { Draw } from "@inchkit/core";
import { DrawBalls } from "./ball";

export function LatestDraw({ draw }: { draw: Draw }) {
  return (
    <section
      aria-label="最新一期"
      className="rounded-[18px] bg-white p-4 shadow-[0_6px_18px_rgba(15,23,42,0.05)]"
    >
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="text-sm font-semibold tracking-tight text-[#0F172A]">
          第 {draw.issue} 期
        </h2>
        <span className="text-xs text-[#94A3B8]">{draw.drawDate}</span>
      </div>
      <DrawBalls reds={draw.reds} blue={draw.blue} />
    </section>
  );
}
