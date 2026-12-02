"use client";

export function SelectionBar({
  count,
  onSave,
  saving,
}: {
  count: number;
  onSave: () => void;
  saving: boolean;
}) {
  if (count === 0) {
    return null;
  }

  return (
    <div className="fixed inset-x-0 bottom-16 z-10 mx-auto w-full max-w-[480px] px-4">
      <div className="flex items-center gap-3 rounded-2xl border border-[#E9EDF3] bg-white p-2 shadow-[0_8px_24px_rgba(15,23,42,0.10)]">
        <span className="flex-1 pl-2 text-[11px] text-[#64748B]">
          已选 <strong className="text-[#0F172A]">{count}</strong> 组
        </span>
        <button
          type="button"
          onClick={onSave}
          disabled={saving}
          className="rounded-xl bg-[#0F172A] px-5 py-2.5 text-xs font-bold text-white disabled:opacity-50"
        >
          {saving ? "保存中…" : "确定选择"}
        </button>
      </div>
    </div>
  );
}
