import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Draw } from "@inchkit/core";
import { createDb, type Db } from "./client";
import {
  countDraws,
  getAllDrawsAsc,
  getDrawsBefore,
  getLatestDraws,
  getSyncState,
  saveSyncState,
  upsertDraws,
} from "./repository";

function draw(issue: string, drawDate: string, blue = "10"): Draw {
  return {
    issue,
    drawDate,
    reds: ["02", "14", "19", "21", "24", "27"],
    blue,
  };
}

describe("draw repository", () => {
  let db: Db;

  beforeEach(() => {
    db = createDb(":memory:");
  });

  afterEach(() => {
    (db as unknown as { $client: { close: () => void } }).$client.close();
  });

  it("inserts draws and counts them", () => {
    const result = upsertDraws(db, [
      draw("2026137", "2026-11-29"),
      draw("2026138", "2026-12-01"),
    ]);

    expect(result).toEqual({ added: 2, updated: 0 });
    expect(countDraws(db)).toBe(2);
  });

  it("upserts the same issue idempotently and updates fields", () => {
    upsertDraws(db, [draw("2026138", "2026-12-01", "10")]);

    const result = upsertDraws(db, [draw("2026138", "2026-12-01", "11")], 123);

    expect(result).toEqual({ added: 0, updated: 1 });
    expect(countDraws(db)).toBe(1);
    expect(getLatestDraws(db, 10)[0]?.blue).toBe("11");
  });

  it("returns latest draws in descending order", () => {
    upsertDraws(db, [
      draw("2026136", "2026-11-26"),
      draw("2026138", "2026-12-01"),
      draw("2026137", "2026-11-29"),
    ]);

    expect(getLatestDraws(db, 10).map((item) => item.issue)).toEqual([
      "2026138",
      "2026137",
      "2026136",
    ]);
  });

  it("paginates with a cursor without duplicates", () => {
    upsertDraws(db, [
      draw("2026136", "2026-11-26"),
      draw("2026137", "2026-11-29"),
      draw("2026138", "2026-12-01"),
    ]);

    const firstPage = getDrawsBefore(db, "2026139", 2);
    const nextCursor = firstPage.at(-1)?.issue ?? "";
    const secondPage = getDrawsBefore(db, nextCursor, 2);

    expect(firstPage.map((item) => item.issue)).toEqual(["2026138", "2026137"]);
    expect(secondPage.map((item) => item.issue)).toEqual(["2026136"]);
  });

  it("returns all draws in ascending order", () => {
    upsertDraws(db, [
      draw("2026138", "2026-12-01"),
      draw("2026136", "2026-11-26"),
      draw("2026137", "2026-11-29"),
    ]);

    expect(getAllDrawsAsc(db).map((item) => item.issue)).toEqual([
      "2026136",
      "2026137",
      "2026138",
    ]);
    expect(getAllDrawsAsc(db)[0]?.reds).toEqual([
      "02",
      "14",
      "19",
      "21",
      "24",
      "27",
    ]);
  });

  it("saves and reads sync state", () => {
    expect(getSyncState(db)).toBeNull();

    saveSyncState(db, {
      key: "ssq",
      lastAttemptAt: 100,
      lastSuccessAt: 90,
      latestIssue: "2026138",
      totalDraws: 3,
    });

    expect(getSyncState(db)).toEqual({
      key: "ssq",
      lastAttemptAt: 100,
      lastSuccessAt: 90,
      latestIssue: "2026138",
      totalDraws: 3,
    });
  });
});
