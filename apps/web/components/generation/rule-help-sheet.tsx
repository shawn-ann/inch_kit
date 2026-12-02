"use client";

import { useEffect } from "react";

const STRATEGY_HELP = [
  { name: "热号型", text: "优先选近 {range} 期出现次数多的号码" },
  { name: "冷号型", text: "优先选近 {range} 期出现次数少的号码" },
  { name: "遗漏型", text: "优先选当前遗漏期数较长的号码" },
  { name: "均衡型", text: "综合冷热权重与遗漏权重" },
  { name: "随机对照", text: "在约束条件内均匀随机" },
];

const CONSTRAINT_HELP = [
  { name: "和值", text: "6 个红球之和 80–120" },
  { name: "奇偶", text: "奇数红球 2–4 个" },
  { name: "大小", text: "大号（17–33）2–4 个" },
  { name: "三区", text: "01–11、12–22、23–33 每区至少 1 个、最多 3 个" },
];

export function RuleHelpSheet({
  open,
  range,
  onClose,
}: {
  open: boolean;
  range: number;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!open) {
      return;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/30"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="rule-help-title"
        onClick={(event) => event.stopPropagation()}
        className="max-h-[80vh] w-full max-w-[480px] overflow-y-auto rounded-t-[24px] bg-white px-5 pt-5 pb-[max(20px,env(safe-area-inset-bottom))] shadow-[0_-10px_40px_rgba(15,23,42,0.18)]"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2
            id="rule-help-title"
            className="text-base font-extrabold text-[#0F172A]"
          >
            规则说明
          </h2>
          <button
            type="button"
            aria-label="关闭规则说明"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F1F5F9] text-lg leading-none text-[#64748B]"
          >
            ×
          </button>
        </div>

        <section className="mb-4">
          <h3 className="mb-2 text-xs font-bold text-[#0F172A]">生成策略</h3>
          <ul className="space-y-1.5 text-[11px] leading-relaxed text-[#64748B]">
            {STRATEGY_HELP.map((item) => (
              <li key={item.name}>
                <strong className="text-[#0F172A]">{item.name}</strong>：
                {item.text.replace("{range}", String(range))}
              </li>
            ))}
          </ul>
        </section>

        <section className="mb-4">
          <h3 className="mb-2 text-xs font-bold text-[#0F172A]">约束条件</h3>
          <ul className="space-y-1.5 text-[11px] leading-relaxed text-[#64748B]">
            {CONSTRAINT_HELP.map((item) => (
              <li key={item.name}>
                <strong className="text-[#0F172A]">{item.name}</strong>：
                {item.text}
              </li>
            ))}
          </ul>
        </section>

        <section className="mb-4">
          <h3 className="mb-2 text-xs font-bold text-[#0F172A]">展示指标</h3>
          <p className="text-[11px] leading-relaxed text-[#64748B]">
            <strong className="text-[#0F172A]">连号/重号</strong>
            ：只展示实际连号/重号数量，不参与生成或过滤。
          </p>
        </section>

        <p className="rounded-xl bg-[#F8FAFC] px-3 py-2 text-[10px] leading-relaxed text-[#64748B]">
          多个策略按选择顺序循环生成；多个约束同时生效（AND）。
        </p>
      </div>
    </div>
  );
}
