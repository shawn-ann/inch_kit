import type { Draw } from "@inchkit/core";
import { asc, count, desc, eq, inArray, lt } from "drizzle-orm";
import type { Db } from "./client";
import { draws as drawsTable, syncState as syncStateTable } from "./schema";

export type SyncState = {
  key: string;
  lastAttemptAt: number | null;
  lastSuccessAt: number | null;
  latestIssue: string | null;
  totalDraws: number;
};

function toDraw(row: typeof drawsTable.$inferSelect): Draw {
  return {
    issue: row.issue,
    drawDate: row.drawDate,
    reds: row.reds,
    blue: row.blue,
  };
}

export function upsertDraws(
  db: Db,
  draws: Draw[],
  now = Date.now(),
): { added: number; updated: number } {
  if (draws.length === 0) {
    return { added: 0, updated: 0 };
  }

  const issues = draws.map((draw) => draw.issue);
  const existing = db
    .select({ issue: drawsTable.issue })
    .from(drawsTable)
    .where(inArray(drawsTable.issue, issues))
    .all();
  const existingIssues = new Set(existing.map((row) => row.issue));

  for (const draw of draws) {
    db.insert(drawsTable)
      .values({
        issue: draw.issue,
        drawDate: draw.drawDate,
        reds: draw.reds,
        blue: draw.blue,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: drawsTable.issue,
        set: {
          drawDate: draw.drawDate,
          reds: draw.reds,
          blue: draw.blue,
          updatedAt: now,
        },
      })
      .run();
  }

  return {
    added: draws.filter((draw) => !existingIssues.has(draw.issue)).length,
    updated: draws.filter((draw) => existingIssues.has(draw.issue)).length,
  };
}

export function getLatestDraws(db: Db, limit: number): Draw[] {
  return db
    .select()
    .from(drawsTable)
    .orderBy(desc(drawsTable.drawDate), desc(drawsTable.issue))
    .limit(limit)
    .all()
    .map(toDraw);
}

export function getDrawsBefore(db: Db, cursor: string, limit: number): Draw[] {
  return db
    .select()
    .from(drawsTable)
    .where(lt(drawsTable.issue, cursor))
    .orderBy(desc(drawsTable.issue))
    .limit(limit)
    .all()
    .map(toDraw);
}

export function getAllDrawsAsc(db: Db): Draw[] {
  return db
    .select()
    .from(drawsTable)
    .orderBy(asc(drawsTable.drawDate), asc(drawsTable.issue))
    .all()
    .map(toDraw);
}

export function countDraws(db: Db): number {
  const row = db.select({ value: count() }).from(drawsTable).get();
  return row?.value ?? 0;
}

export function getSyncState(db: Db, key = "ssq"): SyncState | null {
  const row = db
    .select()
    .from(syncStateTable)
    .where(eq(syncStateTable.key, key))
    .get();

  if (!row) {
    return null;
  }

  return {
    key: row.key,
    lastAttemptAt: row.lastAttemptAt,
    lastSuccessAt: row.lastSuccessAt,
    latestIssue: row.latestIssue,
    totalDraws: row.totalDraws,
  };
}

export function saveSyncState(db: Db, state: SyncState): void {
  db.insert(syncStateTable)
    .values(state)
    .onConflictDoUpdate({
      target: syncStateTable.key,
      set: {
        lastAttemptAt: state.lastAttemptAt,
        lastSuccessAt: state.lastSuccessAt,
        latestIssue: state.latestIssue,
        totalDraws: state.totalDraws,
      },
    })
    .run();
}
