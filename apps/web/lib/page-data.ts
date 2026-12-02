import { computeStats, type Draw, type StatsPayload } from "@inchkit/core";

export function formatUpdatedAt(timestamp: number | null): string | null {
  if (timestamp === null) {
    return null;
  }

  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(timestamp));
}

export function buildInitialPageData(
  allAsc: Draw[],
  lastUpdated: number | null,
  syncError: string | null,
): {
  initialDraws: Draw[];
  initialStats: StatsPayload;
  formattedUpdatedAt: string | null;
  syncError: string | null;
} {
  return {
    initialDraws: allAsc.slice(-30).reverse(),
    initialStats: computeStats(allAsc, 30),
    formattedUpdatedAt: formatUpdatedAt(lastUpdated),
    syncError,
  };
}
