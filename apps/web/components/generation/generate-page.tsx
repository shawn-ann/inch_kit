"use client";

import { useRef, useState } from "react";
import {
  DEFAULT_GENERATION_PARAMS,
  type Candidate,
  type GenerationParams,
  type GenerationResult,
} from "@inchkit/core";
import { LotteryTabs } from "../lottery-tabs";
import { Toast } from "../toast";
import { CandidateCard } from "./candidate-card";
import { ParameterPanel } from "./parameter-panel";

type SaveResult = {
  saved: unknown[];
  duplicates: number;
};

export function GeneratePage() {
  const [params, setParams] = useState<GenerationParams>(
    DEFAULT_GENERATION_PARAMS,
  );
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{
    id: number;
    message: string;
    tone: "success" | "warning" | "error";
  } | null>(null);
  const toastId = useRef(0);

  function showToast(
    message: string,
    tone: "success" | "warning" | "error",
  ) {
    toastId.current += 1;
    setToast({ id: toastId.current, message, tone });
  }

  async function handleGenerate() {
    setLoading(true);
    setToast(null);

    try {
      const response = await fetch("/api/generate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(params),
      });
      const payload = (await response.json()) as
        | GenerationResult
        | { message?: string };

      if (!response.ok) {
        setCandidates([]);
        setSelected(new Set());
        showToast(
          "message" in payload && payload.message
            ? payload.message
            : "生成失败，请调整规则后重试",
          "error",
        );
        return;
      }

      setCandidates((payload as GenerationResult).candidates);
      setSelected(new Set());
    } catch {
      showToast("网络异常，未能生成候选", "error");
    } finally {
      setLoading(false);
    }
  }

  function toggleCandidate(index: number) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(index)) {
        next.delete(index);
      } else {
        next.add(index);
      }
      return next;
    });
  }

  async function handleSave() {
    const chosen = candidates.filter((_, index) => selected.has(index));
    if (chosen.length === 0 || saving) {
      return;
    }

    setSaving(true);
    setToast(null);

    try {
      const response = await fetch("/api/picks", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ candidates: chosen, params }),
      });
      const payload = (await response.json()) as
        | SaveResult
        | { message?: string };

      if (!response.ok) {
        showToast(
          "message" in payload && payload.message
            ? payload.message
            : "保存失败，请稍后重试",
          "error",
        );
        return;
      }

      const result = payload as SaveResult;
      if (result.saved.length === 0 && result.duplicates > 0) {
        showToast("该号码已保存", "warning");
      } else if (result.duplicates > 0) {
        showToast(
          `已保存 ${result.saved.length} 注，${result.duplicates} 注已存在`,
          "warning",
        );
      } else {
        showToast(`已保存 ${result.saved.length} 注`, "success");
      }
      setSelected(new Set());
    } catch {
      showToast("网络异常，未能保存号码", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col gap-3 px-4 pt-5 pb-40">
      <header className="px-1">
        <h1 className="text-lg font-extrabold tracking-tight text-[#0F172A]">
          生成号码
        </h1>
        <p className="text-[11px] text-[#94A3B8]">双色球 · 参考历史走势</p>
      </header>

      <ParameterPanel
        params={params}
        onChange={setParams}
        onGenerate={handleGenerate}
        loading={loading}
      />

      {candidates.length === 0 ? (
        <section className="rounded-[18px] bg-white p-6 text-center shadow-[0_6px_18px_rgba(15,23,42,0.05)]">
          <p className="text-sm font-semibold text-[#0F172A]">还没有候选号码</p>
          <p className="mt-1 text-[11px] text-[#94A3B8]">
            设置参数后，点击上方按钮生成。
          </p>
        </section>
      ) : (
        <div className="flex flex-col gap-2">
          <p className="px-1 text-[10px] text-[#94A3B8]">
            已生成 {candidates.length} 组候选
          </p>
          {candidates.map((candidate, index) => (
            <CandidateCard
              key={`${candidate.reds.join(",")}|${candidate.blue}`}
              candidate={candidate}
              selected={selected.has(index)}
              onToggle={() => toggleCandidate(index)}
            />
          ))}
        </div>
      )}

      {candidates.length > 0 ? (
        <div className="fixed inset-x-0 bottom-16 z-10 mx-auto w-full max-w-[480px] px-4">
          <div className="flex items-center gap-3 rounded-2xl border border-[#E9EDF3] bg-white p-2 shadow-[0_8px_24px_rgba(15,23,42,0.10)]">
            <span className="flex-1 pl-2 text-[11px] text-[#64748B]">
              已选 <strong className="text-[#0F172A]">{selected.size}</strong> 组
            </span>
            <button
              type="button"
              onClick={handleSave}
              disabled={selected.size === 0 || saving}
              className="rounded-xl bg-[#0F172A] px-5 py-2.5 text-xs font-bold text-white disabled:opacity-50"
            >
              {saving ? "保存中…" : "确定选择"}
            </button>
          </div>
        </div>
      ) : null}

      {toast ? (
        <Toast
          key={toast.id}
          message={toast.message}
          tone={toast.tone}
          onClose={() => setToast(null)}
        />
      ) : null}

      <LotteryTabs active="generate" />
    </main>
  );
}
