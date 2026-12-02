"use client";

import { useEffect, useRef } from "react";

export type ToastTone = "success" | "error";

export function Toast({
  message,
  tone = "success",
  onClose,
  duration = 3000,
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

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-40 z-30 mx-auto w-full max-w-[480px] px-4">
      <div
        role={tone === "error" ? "alert" : "status"}
        aria-live={tone === "error" ? "assertive" : "polite"}
        className={`pointer-events-auto rounded-xl px-4 py-3 text-center text-xs font-medium shadow-[0_10px_30px_rgba(15,23,42,0.22)] ${
          tone === "error" ? "bg-[#B91C1C] text-white" : "bg-[#0F172A] text-white"
        }`}
      >
        {message}
      </div>
    </div>
  );
}
