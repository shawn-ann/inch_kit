"use client";

export function SelectionBar({
  count,
  targetIssue,
  onSave,
  saving,
}: {
  count: number;
  targetIssue: string | null;
  onSave: () => void;
  saving: boolean;
}) {
  if (count === 0) {
    return null;
  }

  return (
    <div className="border-b border-[#E9EDF3] px-4 py-2.5">
      <div className="flex items-center gap-3">
        <span className="flex-1">
          <span className="block text-[11px] text-[#64748B]">
            已选 <strong className="text-[#0F172A]">{count}</strong> 组
          </span>
          <span className="mt-0.5 block text-[10px] text-[#94A3B8]">
            {targetIssue ? `目标期号 ${targetIssue}` : "目标期号待定"}
          </span>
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
