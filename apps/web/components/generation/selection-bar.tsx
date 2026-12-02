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
    <div className="border-b border-[#E9EDF3] px-4 py-2.5">
      <div className="flex items-center gap-3">
        <span className="flex-1 text-[11px] text-[#64748B]">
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
