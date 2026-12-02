import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Draw } from "@inchkit/core";
import { createDb, type Db } from "../db/client";
import {
  countDraws,
  getLatestDraws,
  getSyncState,
  upsertDraws,
} from "../db/repository";
import { createSyncService } from "./sync";

function issue(number: number): string {
  return `2026${String(number).padStart(3, "0")}`;
}

function date(dayOffset: number): string {
  return new Date(Date.UTC(2026, 0, 1 + dayOffset)).toISOString().slice(0, 10);
}

function record(number: number, dayOffset: number, blue = "10") {
  return {
    code: issue(number),
    date: `${date(dayOffset)}(一)`,
    red: "02,14,19,21,24,27",
    blue,
  };
}

function draw(number: number, dayOffset: number, blue = "01"): Draw {
  return {
    issue: issue(number),
    drawDate: date(dayOffset),
    reds: ["01", "02", "03", "04", "05", "06"],
    blue,
  };
}

function makeFetcher(
  pages: Record<number, ReturnType<typeof record>[]>,
  total = Object.values(pages).flat().length,
) {
  const mock = vi.fn(async (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    const pageNo = Number(url.searchParams.get("pageNo"));
    const result = pages[pageNo] ?? [];

    return new Response(
      JSON.stringify({ state: 0, message: "ok", total, result }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  });

  return { fetcher: mock as unknown as typeof fetch, mock };
}

describe("createSyncService", () => {
  let db: Db;
  let now: number;

  beforeEach(() => {
    db = createDb(":memory:");
    now = 1_000_000;
  });

  afterEach(() => {
    (db as unknown as { $client: { close: () => void } }).$client.close();
  });

  it("performs a full fetch when the database is empty", async () => {
    const { fetcher, mock } = makeFetcher({
      1: [record(137, 0), record(138, 1)],
    });
    const service = createSyncService({
      db,
      fetcher,
      now: () => now,
      sleep: async () => {},
    });

    const result = await service.ensureFresh();

    expect(result).toEqual({
      ok: true,
      latestIssue: issue(138),
      added: 2,
      updated: 0,
    });
    expect(countDraws(db)).toBe(2);
    expect(mock).toHaveBeenCalledTimes(1);

    const url = new URL(String(mock.mock.calls[0]?.[0]));
    expect(url.searchParams.get("pageSize")).toBe("3000");
    expect(getSyncState(db)?.lastSuccessAt).toBe(now);
  });

  it("keeps fetching full-history pages until the reported total is covered", async () => {
    const { fetcher, mock } = makeFetcher({
      1: [record(1, 0), record(2, 1)],
      2: [record(3, 2), record(4, 3), record(5, 4)],
    });
    const service = createSyncService({
      db,
      fetcher,
      now: () => now,
      sleep: async () => {},
    });

    const result = await service.ensureFresh();

    expect(result.ok).toBe(true);
    expect(result.added).toBe(5);
    expect(mock).toHaveBeenCalledTimes(2);
    expect(countDraws(db)).toBe(5);
  });

  it("skips the network inside the cooldown window", async () => {
    const { fetcher, mock } = makeFetcher({ 1: [record(138, 0)] });
    const service = createSyncService({
      db,
      fetcher,
      now: () => now,
      ttlMs: 300_000,
      sleep: async () => {},
    });

    await service.ensureFresh();
    now += 1_000;
    const second = await service.ensureFresh();

    expect(second.added).toBe(0);
    expect(mock).toHaveBeenCalledTimes(1);
  });

  it("fetches older pages until it overlaps local data", async () => {
    upsertDraws(
      db,
      Array.from({ length: 6 }, (_, index) => draw(130 + index, index)),
    );
    const { fetcher, mock } = makeFetcher({
      1: Array.from({ length: 11 }, (_, index) => record(140 + index, 10 + index)),
      2: Array.from({ length: 10 }, (_, index) => record(130 + index, index)),
    });
    const service = createSyncService({
      db,
      fetcher,
      now: () => now,
      sleep: async () => {},
    });

    const result = await service.ensureFresh(true);

    expect(result.ok).toBe(true);
    expect(result.added).toBe(15);
    expect(mock).toHaveBeenCalledTimes(2);
    expect(countDraws(db)).toBe(21);
    expect(getLatestDraws(db, 1)[0]?.issue).toBe(issue(150));
  });

  it("keeps cached data when the source fails", async () => {
    upsertDraws(db, [draw(137, 0), draw(138, 1)]);
    const mock = vi.fn(async () => {
      throw new Error("network down");
    });
    const sleep = vi.fn(async (ms: number) => {
      void ms;
    });
    const service = createSyncService({
      db,
      fetcher: mock as unknown as typeof fetch,
      now: () => now,
      sleep,
    });

    const result = await service.ensureFresh(true);

    expect(result.ok).toBe(false);
    expect(result.error).toContain("network down");
    expect(countDraws(db)).toBe(2);
    expect(mock).toHaveBeenCalledTimes(3);
    expect(sleep.mock.calls.map((call) => call[0])).toEqual([2_000, 5_000]);
    expect(getSyncState(db)?.lastAttemptAt).toBe(now);
  });

  it("does not clear data on an empty official response", async () => {
    upsertDraws(db, [draw(138, 0)]);
    const { fetcher } = makeFetcher({ 1: [] });
    const service = createSyncService({
      db,
      fetcher,
      now: () => now,
      sleep: async () => {},
    });

    const result = await service.ensureFresh(true);

    expect(result.ok).toBe(false);
    expect(countDraws(db)).toBe(1);
    expect(getLatestDraws(db, 1)[0]?.issue).toBe(issue(138));
  });

  it("shares one in-flight sync between concurrent callers", async () => {
    const { fetcher, mock } = makeFetcher({ 1: [record(138, 0)] });
    const service = createSyncService({
      db,
      fetcher,
      now: () => now,
      sleep: async () => {},
    });

    const [first, second] = await Promise.all([
      service.ensureFresh(),
      service.ensureFresh(),
    ]);

    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    expect(mock).toHaveBeenCalledTimes(1);
  });
});
