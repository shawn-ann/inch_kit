import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  GenerationImpossibleError,
  type Candidate,
  type GenerationResult,
  generateCandidates,
} from "@inchkit/core";
import { createDb, type Db } from "../../lib/db/client";
import { upsertDraws } from "../../lib/db/repository";
import { createGenerateHandler } from "../../lib/api/generate-handler";

const candidate: Candidate = {
  reds: ["02", "14", "19", "21", "24", "27"],
  blue: "10",
  strategy: "balanced",
  strategyLabel: "均衡型",
  metrics: { sum: 107 },
  explanation: "test",
};

function request(body: unknown): Request {
  return new Request("http://localhost/api/generate", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/generate", () => {
  let db: Db;

  beforeEach(() => {
    db = createDb(":memory:");
  });

  afterEach(() => {
    (db as unknown as { $client: { close: () => void } }).$client.close();
  });

  it("returns generated candidates for valid params", async () => {
    const result: GenerationResult = { candidates: [candidate], seed: 123 };
    const generate = vi.fn(() => result) as unknown as typeof generateCandidates;
    const handler = createGenerateHandler({
      db,
      generate,
      nextSeed: () => 123,
    });

    const response = await handler(
      request({
        range: 50,
        count: 5,
        strategies: ["hot", "cold", "omission", "balanced", "random"],
        constraints: ["sum"],
        displayMetrics: [],
      }),
    );
    const body = (await response.json()) as GenerationResult;

    expect(response.status).toBe(200);
    expect(body).toEqual({ ...result, targetIssue: null });
    expect(generate).toHaveBeenCalledWith([], {
      range: 50,
      count: 5,
      strategies: ["hot", "cold", "omission", "balanced", "random"],
      constraints: ["sum"],
      displayMetrics: [],
    }, { seed: 123 });
  });

  it("returns the next issue based on the latest draw and draw cutoff", async () => {
    upsertDraws(db, [
      {
        issue: "2026138",
        drawDate: "2026-12-01",
        reds: ["02", "14", "19", "21", "24", "27"],
        blue: "10",
      },
    ]);
    const result: GenerationResult = { candidates: [candidate], seed: 123 };
    const generate = vi.fn(() => result) as unknown as typeof generateCandidates;
    const handler = createGenerateHandler({
      db,
      generate,
      nextSeed: () => 123,
      now: () => new Date("2026-12-02T08:00:00+08:00"),
    });

    const response = await handler(
      request({
        range: 50,
        count: 5,
        strategies: ["random"],
        constraints: ["sum"],
        displayMetrics: [],
      }),
    );
    const body = (await response.json()) as { targetIssue: string | null };

    expect(body.targetIssue).toBe("2026139");
  });

  it("rejects empty strategies and invalid counts", async () => {
    const handler = createGenerateHandler({ db });

    const empty = await handler(
      request({ range: 50, count: 5, strategies: [], constraints: [], displayMetrics: [] }),
    );
    const invalidCount = await handler(
      request({ range: 50, count: 4, strategies: ["random"], constraints: ["sum"], displayMetrics: [] }),
    );

    expect(empty.status).toBe(422);
    expect(invalidCount.status).toBe(422);
    expect(await empty.json()).toMatchObject({ error: "invalid_params" });
  });

  it("returns generation_impossible when the generator cannot satisfy rules", async () => {
    const generate = vi.fn(() => {
      throw new GenerationImpossibleError("no solution");
    }) as unknown as typeof generateCandidates;
    const handler = createGenerateHandler({ db, generate });

    const response = await handler(
      request({ range: 50, count: 5, strategies: ["random"], constraints: ["sum"], displayMetrics: [] }),
    );

    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({
      error: "generation_impossible",
    });
  });

  it("rejects malformed JSON", async () => {
    const handler = createGenerateHandler({ db });
    const response = await handler(
      new Request("http://localhost/api/generate", {
        method: "POST",
        body: "not json",
      }),
    );

    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({ error: "invalid_json" });
  });
});
