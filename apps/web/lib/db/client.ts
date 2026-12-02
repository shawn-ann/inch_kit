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
  reference_range INTEGER NOT NULL,
  dimensions TEXT NOT NULL,
  metrics TEXT NOT NULL,
  explanation TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  selected_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS picks_numbers_unique ON picks (reds, blue);
`;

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

  return drizzle(sqlite, { schema });
}

const globalForDb = globalThis as typeof globalThis & {
  __inchkitDb?: Db;
};

export function getDb(): Db {
  globalForDb.__inchkitDb ??= createDb();
  return globalForDb.__inchkitDb;
}
