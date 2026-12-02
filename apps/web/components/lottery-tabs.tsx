import type { ReactNode } from "react";
import Link from "next/link";

const TABS = [
  { key: "trend", label: "走势", href: "/", icon: "⌁" },
  { key: "generate", label: "生成", href: "/generate", icon: "✦" },
  { key: "picks", label: "我的", href: "/picks", icon: "☰" },
] as const;

export function LotteryTabs({
  active,
  action,
}: {
  active: "trend" | "generate" | "picks";
  action?: ReactNode;
}) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-20 mx-auto w-full max-w-[480px] border-t border-[#E9EDF3] bg-white">
      {action}
      <nav
        aria-label="彩票功能"
        className="px-4 pt-2 pb-[max(8px,env(safe-area-inset-bottom))]"
      >
        <div className="flex justify-around">
          {TABS.map((tab) => {
            const isActive = tab.key === active;

            return (
              <Link
                key={tab.key}
                href={tab.href}
                aria-current={isActive ? "page" : undefined}
                className={`flex min-w-16 flex-col items-center gap-0.5 text-[10px] ${
                  isActive
                    ? "font-semibold text-[#0F172A]"
                    : "text-[#94A3B8]"
                }`}
              >
                <span aria-hidden="true" className="text-sm leading-none">
                  {tab.icon}
                </span>
                <span>{tab.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
