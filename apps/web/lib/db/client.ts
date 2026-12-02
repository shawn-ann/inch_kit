import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import {
  drizzle,
  type BetterSQLite3Database,
} from "drizzle-orm/better-sqlite3";
import * as schema from "./schema";

export type Db = BetterSQLite3Database<typeof schema>;

const DDL = `
CREATE TABLE IF NOT EXISTS draws (
  issue TEXT PRIMARY KEY NOT NULL,
  draw_date TEXT NOT NULL,
  reds TEXT NOT NULL,
  blue TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS draws_draw_date_idx ON draws (draw_date DESC);
CREATE TABLE IF NOT EXISTS sync_state (
  key TEXT PRIMARY KEY NOT NULL,
  last_attempt_at INTEGER,
  last_success_at INTEGER,
  latest_issue TEXT,
  total_draws INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS picks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reds TEXT NOT NULL,
  blue TEXT NOT NULL,
  strategy TEXT NOT NULL,
  target_issue TEXT,
  reference_range INTEGER NOT NULL,
  strategies TEXT NOT NULL,
  constraints TEXT NOT NULL,
  display_metrics TEXT NOT NULL,
  metrics TEXT NOT NULL,
  explanation TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  selected_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS picks_numbers_unique ON picks (reds, blue);
`;

type PicksColumn = { name: string };
type LegacyPickRow = { id: number; dimensions: string };

function migrateLegacyPicks(sqlite: Database.Database): void {
  const columns = sqlite
    .prepare("PRAGMA table_info(picks)")
    .all() as PicksColumn[];
  const names = new Set(columns.map((column) => column.name));

  if (!names.has("target_issue")) {
    sqlite.exec("ALTER TABLE picks ADD COLUMN target_issue TEXT");
  }

  if (!names.has("dimensions")) {
    return;
  }

  if (!names.has("strategies")) {
    sqlite.exec(
      "ALTER TABLE picks ADD COLUMN strategies TEXT NOT NULL DEFAULT '[]'",
    );
    sqlite.exec(
      "ALTER TABLE picks ADD COLUMN constraints TEXT NOT NULL DEFAULT '[]'",
    );
    sqlite.exec(
      "ALTER TABLE picks ADD COLUMN display_metrics TEXT NOT NULL DEFAULT '[]'",
    );
  }

  const rows = sqlite
    .prepare("SELECT id, dimensions FROM picks")
    .all() as LegacyPickRow[];
  const update = sqlite.prepare(
    "UPDATE picks SET strategies = ?, constraints = ?, display_metrics = ? WHERE id = ?",
  );
  const constraints = new Set(["sum", "odd-even", "big-small", "zones"]);

  for (const row of rows) {
    let dimensions: string[] = [];
    try {
      const parsed = JSON.parse(row.dimensions) as unknown;
      if (Array.isArray(parsed)) {
        dimensions = parsed.filter(
          (value): value is string => typeof value === "string",
        );
      }
    } catch {
      dimensions = [];
    }

    const strategies: string[] = [];
    const hasHotCold = dimensions.includes("hot-cold");
    const hasOmission = dimensions.includes("omission");

    if (hasHotCold) {
      strategies.push("hot", "cold");
    }
    if (hasOmission) {
      strategies.push("omission");
    }
    if (hasHotCold && hasOmission) {
      strategies.push("balanced");
    }
    strategies.push("random");

    update.run(
      JSON.stringify([...new Set(strategies)]),
      JSON.stringify(dimensions.filter((value) => constraints.has(value))),
      JSON.stringify(
        dimensions.includes("consecutive-repeat")
          ? ["consecutive-repeat"]
          : [],
      ),
      row.id,
    );
  }

  sqlite.exec("ALTER TABLE picks DROP COLUMN dimensions");
}

export function createDb(filePath?: string): Db {
  const target =
    filePath ??
    process.env.DATABASE_PATH ??
    path.join(process.cwd(), "data", "inchkit.db");

  if (target !== ":memory:") {
    fs.mkdirSync(path.dirname(target), { recursive: true });
  }

  const sqlite = new Database(target);
  if (target !== ":memory:") {
    sqlite.pragma("journal_mode = WAL");
  }
  sqlite.exec(DDL);
  migrateLegacyPicks(sqlite);

  return drizzle(sqlite, { schema });
}

const globalForDb = globalThis as typeof globalThis & {
  __inchkitDb?: Db;
};

export function getDb(): Db {
  globalForDb.__inchkitDb ??= createDb();
  return globalForDb.__inchkitDb;
}
