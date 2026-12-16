import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Candidate, GenerationParams } from "@inchkit/core";
import { createDb, type Db } from "./client";
import {
  deletePick,
  listPicks,
  listPicksWithResults,
  savePicks,
} from "./picks";
import { upsertDraws } from "./repository";

const params: GenerationParams = {
  range: 50,
  count: 5,
  strategies: ["random"],
  constraints: ["sum"],
  displayMetrics: [],
};

function candidate(
  reds: string[],
  blue: string,
  strategy: Candidate["strategy"] = "balanced",
): Candidate {
  return {
    reds,
    blue,
    strategy,
    strategyLabel: "均衡型",
    metrics: { sum: reds.reduce((total, number) => total + Number(number), 0) },
    explanation: `test ${reds.join(",")}`,
  };
}

describe("picks repository", () => {
  let db: Db;

  beforeEach(() => {
    db = createDb(":memory:");
  });

  afterEach(() => {
    (db as unknown as { $client: { close: () => void } }).$client.close();
  });

  it("saves picks and round-trips JSON fields", () => {
    const result = savePicks(
      db,
      [
        candidate(["02", "14", "19", "21", "24", "27"], "10"),
        candidate(["01", "02", "03", "04", "05", "06"], "16"),
      ],
      params,
      "2026139",
      1_000,
    );

    expect(result).toMatchObject({ duplicates: 0 });
    expect(result.saved).toHaveLength(2);

    const items = listPicks(db);
    const high = items.find((pick) => pick.blue === "10");

    expect(items).toHaveLength(2);
    expect(high?.strategies).toEqual(["random"]);
    expect(high?.constraints).toEqual(["sum"]);
    expect(high?.targetIssue).toBe("2026139");
    expect(high?.metrics).toEqual({ sum: 107 });
    expect(high?.status).toBe("pending");
  });

  it("skips duplicate reds and blue", () => {
    const numbers = candidate(["02", "14", "19", "21", "24", "27"], "10");

    savePicks(db, [numbers], params, "2026139", 1_000);
    const second = savePicks(db, [numbers], params, "2026139", 2_000);

    expect(second).toEqual({ saved: [], duplicates: 1 });
    expect(listPicks(db)).toHaveLength(1);
  });

  it("allows the same reds with a different blue", () => {
    const reds = ["02", "14", "19", "21", "24", "27"];

    savePicks(db, [candidate(reds, "10")], params, "2026139", 1_000);
    const second = savePicks(db, [candidate(reds, "11")], params, "2026139", 2_000);

    expect(second.duplicates).toBe(0);
    expect(second.saved).toHaveLength(1);
    expect(listPicks(db)).toHaveLength(2);
  });

  it("lists picks by selectedAt descending", () => {
    savePicks(
      db,
      [candidate(["01", "02", "03", "04", "05", "06"], "01")],
      params,
      "2026139",
      1_000,
    );
    savePicks(
      db,
      [candidate(["07", "08", "09", "10", "11", "12"], "02")],
      params,
      "2026139",
      2_000,
    );

    expect(listPicks(db).map((pick) => pick.selectedAt)).toEqual([
      2_000, 1_000,
    ]);
  });

  it("migrates the legacy dimensions column", () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "inchkit-picks-"));
    const file = path.join(directory, "legacy.db");
    const legacy = new Database(file);

    legacy.exec(`
      CREATE TABLE picks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        reds TEXT NOT NULL,
        blue TEXT NOT NULL,
        strategy TEXT NOT NULL,
        reference_range INTEGER NOT NULL,
        dimensions TEXT NOT NULL,
        metrics TEXT NOT NULL,
        explanation TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        selected_at INTEGER NOT NULL,
        created_at INTEGER NOT NULL
      );
      INSERT INTO picks (reds, blue, strategy, reference_range, dimensions, metrics, explanation, selected_at, created_at)
      VALUES ('["02","14","19","21","24","27"]', '10', 'balanced', 50,
        '["hot-cold","omission","sum","consecutive-repeat"]', '{}', 'legacy', 1000, 1000);
    `);
    legacy.close();

    const migrated = createDb(file);
    const items = listPicks(migrated);

    expect(items).toHaveLength(1);
    expect(items[0]?.strategies).toEqual([
      "hot",
      "cold",
      "omission",
      "balanced",
      "random",
    ]);
    expect(items[0]?.constraints).toEqual(["sum"]);
    expect(items[0]?.displayMetrics).toEqual(["consecutive-repeat"]);
    expect(items[0]?.targetIssue).toBeNull();

    const columns = (
      migrated as unknown as {
        $client: Database.Database;
      }
    ).$client.prepare("PRAGMA table_info(picks)").all() as { name: string }[];
    expect(columns.map((column) => column.name)).not.toContain("dimensions");
    expect(columns.map((column) => column.name)).toContain("strategies");
    expect(columns.map((column) => column.name)).toContain("target_issue");

    (migrated as unknown as { $client: { close: () => void } }).$client.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  it("deletes existing picks and reports missing ids", () => {
    const saved = savePicks(
      db,
      [candidate(["01", "02", "03", "04", "05", "06"], "01")],
      params,
      "2026139",
      1_000,
    );
    const id = saved.saved[0]!.id;

    expect(deletePick(db, id)).toBe(true);
    expect(listPicks(db)).toHaveLength(0);
    expect(deletePick(db, id)).toBe(false);
  });

  it("keeps a pick pending when only other issues have draws", () => {
    savePicks(
      db,
      [candidate(["02", "14", "19", "21", "24", "27"], "10")],
      params,
      "2026139",
      1_000,
    );
    upsertDraws(db, [
      {
        issue: "2026138",
        drawDate: "2026-12-01",
        reds: ["02", "14", "19", "01", "03", "04"],
        blue: "10",
      },
    ]);

    expect(listPicksWithResults(db)[0]?.result).toEqual({
      status: "pending",
      targetIssue: "2026139",
    });
  });

  it("does not match picks without a target issue", () => {
    savePicks(
      db,
      [candidate(["02", "14", "19", "21", "24", "27"], "10")],
      params,
      null,
      1_000,
    );
    upsertDraws(db, [
      {
        issue: "2026138",
        drawDate: "2026-12-01",
        reds: ["02", "14", "19", "01", "03", "04"],
        blue: "10",
      },
    ]);

    expect(listPicksWithResults(db)[0]?.result).toEqual({
      status: "no-target",
    });
  });

  it("settles results from the matching draw and updates after corrections", () => {
    savePicks(
      db,
      [candidate(["02", "14", "19", "21", "24", "27"], "10")],
      params,
      "2026139",
      1_000,
    );
    const draw = {
      issue: "2026139",
      drawDate: "2026-12-03",
      reds: ["02", "14", "19", "01", "03", "04"],
      blue: "10",
    };
    upsertDraws(db, [draw]);

    expect(listPicksWithResults(db)[0]?.result).toEqual({
      status: "settled",
      targetIssue: "2026139",
      match: {
        level: 5,
        redHits: ["02", "14", "19"],
        redHitCount: 3,
        blueHit: true,
      },
      draw: {
        issue: "2026139",
        drawDate: "2026-12-03",
        reds: ["02", "14", "19", "01", "03", "04"],
        blue: "10",
      },
    });

    upsertDraws(db, [
      {
        issue: "2026139",
        drawDate: "2026-12-03",
        reds: ["01", "03", "04", "05", "06", "07"],
        blue: "11",
      },
    ]);

    const result = listPicksWithResults(db)[0]?.result;
    expect(result?.status).toBe("settled");
    if (result?.status === "settled") {
      expect(result.match.level).toBeNull();
      expect(result.match.redHitCount).toBe(0);
      expect(result.match.blueHit).toBe(false);
    }
  });

  it("orders picks with results by selectedAt and id descending", () => {
    savePicks(
      db,
      [candidate(["01", "02", "03", "04", "05", "06"], "01")],
      params,
      "2026139",
      1_000,
    );
    savePicks(
      db,
      [candidate(["07", "08", "09", "10", "11", "12"], "02")],
      params,
      null,
      2_000,
    );
    savePicks(
      db,
      [candidate(["13", "14", "15", "16", "17", "18"], "03")],
      params,
      "2026139",
      2_000,
    );

    expect(
      listPicksWithResults(db).map((pick) => pick.reds[0]),
    ).toEqual(["13", "07", "01"]);
  });
});
