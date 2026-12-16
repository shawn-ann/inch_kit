import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Candidate, GenerationParams } from "@inchkit/core";
import { createDb, type Db } from "../../lib/db/client";
import {
  createDeletePickHandler,
  createListPicksHandler,
  createSavePicksHandler,
} from "../../lib/api/picks-handler";
import { upsertDraws } from "../../lib/db/repository";

const params: GenerationParams = {
  range: 50,
  count: 5,
  strategies: ["random"],
  constraints: ["sum"],
  displayMetrics: [],
};

function candidate(reds: string[], blue: string): Candidate {
  return {
    reds,
    blue,
    strategy: "balanced",
    strategyLabel: "均衡型",
    metrics: { sum: reds.reduce((total, number) => total + Number(number), 0) },
    explanation: "test",
  };
}

function saveRequest(
  candidates: Candidate[],
  targetIssue: string | null = "2026139",
): Request {
  return new Request("http://localhost/api/picks", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ candidates, params, targetIssue }),
  });
}

describe("picks API", () => {
  let db: Db;

  beforeEach(() => {
    db = createDb(":memory:");
  });

  afterEach(() => {
    (db as unknown as { $client: { close: () => void } }).$client.close();
  });

  it("saves candidates and lists them", async () => {
    const save = createSavePicksHandler(db);
    const list = createListPicksHandler(db);

    const response = await save(
      saveRequest([
        candidate(["02", "14", "19", "21", "24", "27"], "10"),
        candidate(["05", "11", "18", "23", "26", "31"], "12"),
      ]),
    );
    const body = (await response.json()) as {
      saved: unknown[];
      duplicates: number;
    };

    expect(response.status).toBe(200);
    expect(body.saved).toHaveLength(2);
    expect(body.duplicates).toBe(0);
    expect((body.saved[0] as { targetIssue?: string }).targetIssue).toBe(
      "2026139",
    );

    const listed = (await (await list()).json()) as { items: unknown[] };
    expect(listed.items).toHaveLength(2);
  });

  it("reports duplicates without inserting them twice", async () => {
    const save = createSavePicksHandler(db);
    const pick = candidate(["02", "14", "19", "21", "24", "27"], "10");

    await save(saveRequest([pick]));
    const response = await save(saveRequest([pick]));
    const body = (await response.json()) as {
      saved: unknown[];
      duplicates: number;
    };

    expect(body.saved).toHaveLength(0);
    expect(body.duplicates).toBe(1);
  });

  it("rejects invalid candidates and invalid params", async () => {
    const save = createSavePicksHandler(db);

    const invalidNumbers = await save(
      saveRequest([
        candidate(["02", "02", "19", "21", "24", "27"], "10"),
      ]),
    );
    const invalidConstraint = await save(
      saveRequest([candidate(["01", "02", "03", "04", "05", "06"], "10")]),
    );
    const invalidParams = await save(
      new Request("http://localhost/api/picks", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          candidates: [candidate(["02", "14", "19", "21", "24", "27"], "10")],
          params: { range: 10, count: 5, strategies: ["random"], constraints: ["sum"], displayMetrics: [] },
          targetIssue: "2026139",
        }),
      }),
    );

    expect(invalidNumbers.status).toBe(422);
    expect(invalidConstraint.status).toBe(422);
    expect(invalidParams.status).toBe(422);
  });

  it("deletes an existing pick and reports missing ids", async () => {
    const save = createSavePicksHandler(db);
    const remove = createDeletePickHandler(db);
    const response = await save(
      saveRequest([candidate(["02", "14", "19", "21", "24", "27"], "10")]),
    );
    const body = (await response.json()) as {
      saved: { id: number }[];
    };
    const id = body.saved[0]!.id;

    const first = await remove(
      new Request(`http://localhost/api/picks?id=${id}`, { method: "DELETE" }),
    );
    const second = await remove(
      new Request(`http://localhost/api/picks?id=${id}`, { method: "DELETE" }),
    );

    expect(await first.json()).toEqual({ deleted: true });
    expect(await second.json()).toEqual({ deleted: false });
  });

  it("lists pending, settled and no-target results", async () => {
    const save = createSavePicksHandler(db);
    const list = createListPicksHandler(db);

    await save(
      saveRequest([candidate(["02", "14", "19", "21", "24", "27"], "10")]),
    );
    await save(
      saveRequest([candidate(["01", "02", "03", "20", "25", "30"], "01")], null),
    );

    const listed = (await (await list()).json()) as {
      items: { blue: string; result: unknown }[];
    };
    const pending = listed.items.find((item) => item.blue === "10");
    const noTarget = listed.items.find((item) => item.blue === "01");

    expect(pending?.result).toEqual({
      status: "pending",
      targetIssue: "2026139",
    });
    expect(noTarget?.result).toEqual({ status: "no-target" });

    upsertDraws(db, [
      {
        issue: "2026139",
        drawDate: "2026-12-03",
        reds: ["02", "14", "19", "01", "03", "04"],
        blue: "10",
      },
    ]);

    const settled = (await (await list()).json()) as {
      items: { blue: string; result: unknown }[];
    };

    expect(settled.items.find((item) => item.blue === "10")?.result).toMatchObject({
      status: "settled",
      targetIssue: "2026139",
      match: {
        level: 5,
        redHits: ["02", "14", "19"],
        redHitCount: 3,
        blueHit: true,
      },
    });
  });
});
