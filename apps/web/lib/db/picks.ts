import type {
  Candidate,
  CandidateMetrics,
  DimensionKey,
  GenerationParams,
} from "@inchkit/core";
import { and, desc, eq } from "drizzle-orm";
import type { Db } from "./client";
import { picks as picksTable } from "./schema";

export type PickRecord = {
  id: number;
  reds: string[];
  blue: string;
  strategy: string;
  referenceRange: number;
  dimensions: DimensionKey[];
  metrics: CandidateMetrics;
  explanation: string;
  status: "pending";
  selectedAt: number;
  createdAt: number;
};

function toRecord(row: typeof picksTable.$inferSelect): PickRecord {
  return {
    id: row.id,
    reds: row.reds,
    blue: row.blue,
    strategy: row.strategy,
    referenceRange: row.referenceRange,
    dimensions: row.dimensions,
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
        referenceRange: params.range,
        dimensions: params.dimensions,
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

export function deletePick(db: Db, id: number): boolean {
  const result = db
    .delete(picksTable)
    .where(eq(picksTable.id, id))
    .run();

  return result.changes > 0;
}
