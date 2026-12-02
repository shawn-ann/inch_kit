import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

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
