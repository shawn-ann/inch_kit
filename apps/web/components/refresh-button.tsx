"use client";

export function RefreshButton({
  onClick,
  loading,
}: {
  onClick: () => void;
  loading: boolean;
}) {
  return (
    <button
      type="button"
      aria-label="刷新开奖数据"
      onClick={onClick}
      disabled={loading}
      className="rounded-full border border-[#E9EDF3] bg-white px-2.5 py-1 text-[10px] font-medium text-[#64748B] disabled:opacity-60"
    >
      {loading ? "刷新中…" : "↻ 刷新"}
    </button>
  );
}
