import type {
  CandidateMetrics,
  ConstraintKey,
  DisplayMetric,
  GenerationStrategy,
} from "@inchkit/core";
import {
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

export const draws = sqliteTable("draws", {
  issue: text("issue").primaryKey(),
  drawDate: text("draw_date").notNull(),
  reds: text("reds", { mode: "json" }).$type<string[]>().notNull(),
  blue: text("blue").notNull(),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

export const syncState = sqliteTable("sync_state", {
  key: text("key").primaryKey(),
  lastAttemptAt: integer("last_attempt_at"),
  lastSuccessAt: integer("last_success_at"),
  latestIssue: text("latest_issue"),
  totalDraws: integer("total_draws").notNull().default(0),
});

export const picksTable = sqliteTable(
  "picks",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    reds: text("reds", { mode: "json" }).$type<string[]>().notNull(),
    blue: text("blue").notNull(),
    strategy: text("strategy").notNull(),
    targetIssue: text("target_issue"),
    referenceRange: integer("reference_range").notNull(),
    strategies: text("strategies", { mode: "json" })
      .$type<GenerationStrategy[]>()
      .notNull(),
    constraints: text("constraints", { mode: "json" })
      .$type<ConstraintKey[]>()
      .notNull(),
    displayMetrics: text("display_metrics", { mode: "json" })
      .$type<DisplayMetric[]>()
      .notNull(),
    metrics: text("metrics", { mode: "json" })
      .$type<CandidateMetrics>()
      .notNull(),
    explanation: text("explanation").notNull(),
    status: text("status").$type<"pending">().notNull().default("pending"),
    selectedAt: integer("selected_at").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [
    uniqueIndex("picks_numbers_unique").on(table.reds, table.blue),
  ],
);
