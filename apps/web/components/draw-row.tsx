import type { Draw } from "@inchkit/core";
import { DrawBalls } from "./ball";

export function DrawRow({ draw }: { draw: Draw }) {
  return (
    <li className="flex items-center justify-between gap-3 border-t border-[#F1F5F9] py-3">
      <div className="min-w-0">
        <p className="text-xs font-semibold text-[#0F172A]">{draw.issue}</p>
        <p className="mt-0.5 text-[10px] text-[#94A3B8]">{draw.drawDate}</p>
      </div>
      <DrawBalls reds={draw.reds} blue={draw.blue} />
    </li>
  );
}
