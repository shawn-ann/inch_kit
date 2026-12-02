import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Candidate, GenerationParams } from "@inchkit/core";
import { createDb, type Db } from "./client";
import { deletePick, listPicks, savePicks } from "./picks";

const params: GenerationParams = {
  range: 50,
  count: 5,
  dimensions: ["sum"],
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
      1_000,
    );

    expect(result).toMatchObject({ duplicates: 0 });
    expect(result.saved).toHaveLength(2);

    const items = listPicks(db);
    const high = items.find((pick) => pick.blue === "10");

    expect(items).toHaveLength(2);
    expect(high?.dimensions).toEqual(["sum"]);
    expect(high?.metrics).toEqual({ sum: 107 });
    expect(high?.status).toBe("pending");
  });

  it("skips duplicate reds and blue", () => {
    const numbers = candidate(["02", "14", "19", "21", "24", "27"], "10");

    savePicks(db, [numbers], params, 1_000);
    const second = savePicks(db, [numbers], params, 2_000);

    expect(second).toEqual({ saved: [], duplicates: 1 });
    expect(listPicks(db)).toHaveLength(1);
  });

  it("allows the same reds with a different blue", () => {
    const reds = ["02", "14", "19", "21", "24", "27"];

    savePicks(db, [candidate(reds, "10")], params, 1_000);
    const second = savePicks(db, [candidate(reds, "11")], params, 2_000);

    expect(second.duplicates).toBe(0);
    expect(second.saved).toHaveLength(1);
    expect(listPicks(db)).toHaveLength(2);
  });

  it("lists picks by selectedAt descending", () => {
    savePicks(
      db,
      [candidate(["01", "02", "03", "04", "05", "06"], "01")],
      params,
      1_000,
    );
    savePicks(
      db,
      [candidate(["07", "08", "09", "10", "11", "12"], "02")],
      params,
      2_000,
    );

    expect(listPicks(db).map((pick) => pick.selectedAt)).toEqual([
      2_000, 1_000,
    ]);
  });

  it("deletes existing picks and reports missing ids", () => {
    const saved = savePicks(
      db,
      [candidate(["01", "02", "03", "04", "05", "06"], "01")],
      params,
      1_000,
    );
    const id = saved.saved[0]!.id;

    expect(deletePick(db, id)).toBe(true);
    expect(listPicks(db)).toHaveLength(0);
    expect(deletePick(db, id)).toBe(false);
  });
});
