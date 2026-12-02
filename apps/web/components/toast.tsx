"use client";

import { useEffect, useRef } from "react";

export type ToastTone = "success" | "warning" | "error";

const TONE_STYLES: Record<
  ToastTone,
  { border: string; icon: string; symbol: string }
> = {
  success: {
    border: "border-[#BBF7D0]",
    icon: "bg-[#ECFDF5] text-[#047857]",
    symbol: "✓",
  },
  warning: {
    border: "border-[#FDE68A]",
    icon: "bg-[#FFFBEB] text-[#B45309]",
    symbol: "!",
  },
  error: {
    border: "border-[#FECACA]",
    icon: "bg-[#FEF2F2] text-[#B91C1C]",
    symbol: "!",
  },
};

export function Toast({
  message,
  tone = "success",
  onClose,
  duration = 2500,
}: {
  message: string;
  tone?: ToastTone;
  onClose: () => void;
  duration?: number;
}) {
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const timer = setTimeout(() => onCloseRef.current(), duration);
    return () => clearTimeout(timer);
  }, [duration]);

  const styles = TONE_STYLES[tone];

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-40 z-30 mx-auto flex w-full max-w-[480px] justify-center px-4">
      <div
        data-testid="toast"
        role={tone === "error" ? "alert" : "status"}
        aria-live={tone === "error" ? "assertive" : "polite"}
        className={`pointer-events-auto flex w-fit max-w-[80%] items-center gap-2 rounded-2xl border bg-white px-3.5 py-2.5 text-xs text-[#0F172A] shadow-[0_10px_30px_rgba(15,23,42,0.14)] ${styles.border}`}
      >
        <span
          aria-hidden="true"
          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${styles.icon}`}
        >
          {styles.symbol}
        </span>
        <span className="text-center leading-5">{message}</span>
      </div>
    </div>
  );
}
