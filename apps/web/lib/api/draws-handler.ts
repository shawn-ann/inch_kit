import type { Draw } from "@inchkit/core";
import type { Db } from "../db/client";
import { getDrawsBefore, getLatestDraws } from "../db/repository";

export const DEFAULT_LIMIT = 30;
export const MAX_LIMIT = 100;

export function clampLimit(raw: string | null): number {
  const value = Number(raw ?? DEFAULT_LIMIT);

  if (!Number.isFinite(value) || value <= 0) {
    return DEFAULT_LIMIT;
  }

  return Math.min(Math.floor(value), MAX_LIMIT);
}

export function createDrawsHandler(db: Db) {
  return async (request: Request): Promise<Response> => {
    const url = new URL(request.url);
    const limit = clampLimit(url.searchParams.get("limit"));
    const cursor = url.searchParams.get("cursor");

    const items = cursor
      ? getDrawsBefore(db, cursor, limit)
      : getLatestDraws(db, limit);
    const nextCursor =
      items.length === limit ? (items.at(-1)?.issue ?? null) : null;

    return Response.json({ items, nextCursor });
  };
}
