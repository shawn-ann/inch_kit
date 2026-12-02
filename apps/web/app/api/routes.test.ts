import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Draw } from "@inchkit/core";
import { createDb, type Db } from "../../lib/db/client";
import { upsertDraws } from "../../lib/db/repository";
import { clampLimit, createDrawsHandler } from "../../lib/api/draws-handler";
import { createStatsHandler } from "../../lib/api/stats-handler";
import { createSyncHandler } from "../../lib/api/sync-handler";
import type { SyncService } from "../../lib/sync/sync";

function draw(issue: string, dayOffset: number): Draw {
  return {
    issue,
    drawDate: new Date(Date.UTC(2026, 0, 1 + dayOffset))
      .toISOString()
      .slice(0, 10),
    reds: ["02", "14", "19", "21", "24", "27"],
    blue: "10",
  };
}

describe("api handlers", () => {
  let db: Db;

  beforeEach(() => {
    db = createDb(":memory:");
  });

  afterEach(() => {
    (db as unknown as { $client: { close: () => void } }).$client.close();
  });

  describe("draws", () => {
    it("returns the newest draws with a cursor", async () => {
      upsertDraws(db, [
        draw("2026001", 0),
        draw("2026002", 1),
        draw("2026003", 2),
      ]);

      const handler = createDrawsHandler(db);
      const response = await handler(
        new Request("http://localhost/api/draws?limit=2"),
      );
      const body = (await response.json()) as {
        items: Draw[];
        nextCursor: string | null;
      };

      expect(response.status).toBe(200);
      expect(body.items.map((item) => item.issue)).toEqual([
        "2026003",
        "2026002",
      ]);
      expect(body.nextCursor).toBe("2026002");
    });

    it("clamps limit to 100 and falls back to 30", () => {
      expect(clampLimit("999")).toBe(100);
      expect(clampLimit("0")).toBe(30);
      expect(clampLimit("abc")).toBe(30);
      expect(clampLimit(null)).toBe(30);
    });
  });

  describe("stats", () => {
    it("returns stats for a valid range", async () => {
      upsertDraws(db, [draw("2026001", 0), draw("2026002", 1)]);
      const handler = createStatsHandler(db);

      const response = await handler(
        new Request("http://localhost/api/stats?range=all"),
      );
      const body = (await response.json()) as { range: number; sums: unknown[] };

      expect(response.status).toBe(200);
      expect(body.range).toBe(2);
      expect(body.sums).toHaveLength(2);
    });

    it("falls back to 30 for an invalid range", async () => {
      const handler = createStatsHandler(db);
      const response = await handler(
        new Request("http://localhost/api/stats?range=bogus"),
      );
      const body = (await response.json()) as { range: number };

      expect(body.range).toBe(30);
    });
  });

  describe("sync", () => {
    it("returns 200 when sync succeeds", async () => {
      const sync: SyncService = {
        ensureFresh: vi.fn(async () => ({
          ok: true,
          latestIssue: "2026138",
          added: 1,
          updated: 0,
        })),
      };
      const handler = createSyncHandler(sync);

      const response = await handler();
      const body = (await response.json()) as { ok: boolean };

      expect(response.status).toBe(200);
      expect(body.ok).toBe(true);
      expect(sync.ensureFresh).toHaveBeenCalledWith(true);
    });

    it("returns 502 when sync fails", async () => {
      const sync: SyncService = {
        ensureFresh: vi.fn(async () => ({
          ok: false,
          latestIssue: null,
          added: 0,
          updated: 0,
          error: "network down",
        })),
      };
      const handler = createSyncHandler(sync);

      const response = await handler();

      expect(response.status).toBe(502);
    });
  });
});
