import { computeStats } from "@inchkit/core";
import type { StatsRange } from "@inchkit/core";
import type { Db } from "../db/client";
import { getAllDrawsAsc } from "../db/repository";

export function parseRange(raw: string | null): StatsRange {
  if (raw === "50") {
    return 50;
  }
  if (raw === "100") {
    return 100;
  }
  if (raw === "all") {
    return "all";
  }
  return 30;
}

export function createStatsHandler(db: Db) {
  return async (request: Request): Promise<Response> => {
    const url = new URL(request.url);
    const range = parseRange(url.searchParams.get("range"));

    return Response.json(computeStats(getAllDrawsAsc(db), range));
  };
}
