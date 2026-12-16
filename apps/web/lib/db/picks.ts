import {
  judgeDraw,
  type Candidate,
  type CandidateMetrics,
  type ConstraintKey,
  type DisplayMetric,
  type DrawMatch,
  type GenerationParams,
  type GenerationStrategy,
} from "@inchkit/core";
import { and, desc, eq } from "drizzle-orm";
import type { Db } from "./client";
import { draws as drawsTable, picksTable } from "./schema";

export type PickRecord = {
  id: number;
  reds: string[];
  blue: string;
  strategy: string;
  targetIssue: string | null;
  referenceRange: number;
  strategies: GenerationStrategy[];
  constraints: ConstraintKey[];
  displayMetrics: DisplayMetric[];
  metrics: CandidateMetrics;
  explanation: string;
  status: "pending";
  selectedAt: number;
  createdAt: number;
};

export type PickResult =
  | { status: "no-target" }
  | { status: "pending"; targetIssue: string }
  | {
      status: "settled";
      targetIssue: string;
      match: DrawMatch;
      draw: {
        issue: string;
        drawDate: string;
        reds: string[];
        blue: string;
      };
    };

export type PickRecordWithResult = PickRecord & { result: PickResult };

function toRecord(row: typeof picksTable.$inferSelect): PickRecord {
  return {
    id: row.id,
    reds: row.reds,
    blue: row.blue,
    strategy: row.strategy,
    targetIssue: row.targetIssue,
    referenceRange: row.referenceRange,
    strategies: row.strategies,
    constraints: row.constraints,
    displayMetrics: row.displayMetrics,
    metrics: row.metrics,
    explanation: row.explanation,
    status: row.status,
    selectedAt: row.selectedAt,
    createdAt: row.createdAt,
  };
}

export function savePicks(
  db: Db,
  candidates: Candidate[],
  params: GenerationParams,
  targetIssue: string | null,
  now = Date.now(),
): { saved: PickRecord[]; duplicates: number } {
  const saved: PickRecord[] = [];
  let duplicates = 0;

  for (const candidate of candidates) {
    const existing = db
      .select({ id: picksTable.id })
      .from(picksTable)
      .where(
        and(
          eq(picksTable.reds, candidate.reds),
          eq(picksTable.blue, candidate.blue),
        ),
      )
      .get();

    if (existing) {
      duplicates += 1;
      continue;
    }

    const row = db
      .insert(picksTable)
      .values({
        reds: candidate.reds,
        blue: candidate.blue,
        strategy: candidate.strategy,
        targetIssue,
        referenceRange: params.range,
        strategies: params.strategies,
        constraints: params.constraints,
        displayMetrics: params.displayMetrics,
        metrics: candidate.metrics,
        explanation: candidate.explanation,
        status: "pending",
        selectedAt: now,
        createdAt: now,
      })
      .returning()
      .get();

    if (row) {
      saved.push(toRecord(row));
    }
  }

  return { saved, duplicates };
}

export function listPicks(db: Db): PickRecord[] {
  return db
    .select()
    .from(picksTable)
    .orderBy(desc(picksTable.selectedAt), desc(picksTable.id))
    .all()
    .map(toRecord);
}

export function listPicksWithResults(db: Db): PickRecordWithResult[] {
  const rows = db
    .select({ pick: picksTable, draw: drawsTable })
    .from(picksTable)
    .leftJoin(drawsTable, eq(picksTable.targetIssue, drawsTable.issue))
    .orderBy(desc(picksTable.selectedAt), desc(picksTable.id))
    .all();

  return rows.map((row) => {
    const pick = toRecord(row.pick);
    const draw = row.draw;

    if (!pick.targetIssue) {
      return { ...pick, result: { status: "no-target" } };
    }

    if (!draw) {
      return {
        ...pick,
        result: { status: "pending", targetIssue: pick.targetIssue },
      };
    }

    const drawNumbers = {
      issue: draw.issue,
      drawDate: draw.drawDate,
      reds: draw.reds,
      blue: draw.blue,
    };

    return {
      ...pick,
      result: {
        status: "settled",
        targetIssue: pick.targetIssue,
        match: judgeDraw(pick, drawNumbers),
        draw: drawNumbers,
      },
    };
  });
}

export function deletePick(db: Db, id: number): boolean {
  const result = db
    .delete(picksTable)
    .where(eq(picksTable.id, id))
    .run();

  return result.changes > 0;
}
