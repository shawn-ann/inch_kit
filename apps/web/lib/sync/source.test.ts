import { describe, expect, it } from "vitest";
import { OfficialSourceError, fetchDrawPage } from "./source";

function jsonFetcher(payload: unknown): typeof fetch {
  return async () =>
    new Response(JSON.stringify(payload), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
}

describe("fetchDrawPage", () => {
  it("parses a successful response into normalized draws", async () => {
    const fetcher = jsonFetcher({
      state: 0,
      message: "查询成功",
      total: 2,
      result: [
        {
          code: "2026137",
          date: "2026-11-29(日)",
          red: "02,07,09,12,18,29",
          blue: "12",
        },
        {
          code: "2026138",
          date: "2026-12-01(二)",
          red: "27,02,14,19,21,24",
          blue: "10",
        },
      ],
    });

    const page = await fetchDrawPage(1, 3000, fetcher);

    expect(page.total).toBe(2);
    expect(page.draws.map((draw) => draw.issue)).toEqual(["2026137", "2026138"]);
    expect(page.draws[1]?.reds).toEqual([
      "02",
      "14",
      "19",
      "21",
      "24",
      "27",
    ]);
  });

  it("throws when the official state is not zero", async () => {
    const fetcher = jsonFetcher({
      state: 1,
      message: "查询失败",
      total: 0,
      result: [],
    });

    await expect(fetchDrawPage(1, 30, fetcher)).rejects.toBeInstanceOf(
      OfficialSourceError,
    );
  });

  it("throws when the result is empty", async () => {
    const fetcher = jsonFetcher({
      state: 0,
      message: "查询成功",
      total: 0,
      result: [],
    });

    await expect(fetchDrawPage(1, 30, fetcher)).rejects.toBeInstanceOf(
      OfficialSourceError,
    );
  });

  it("throws when a record is missing a required field", async () => {
    const fetcher = jsonFetcher({
      state: 0,
      message: "查询成功",
      total: 1,
      result: [
        {
          code: "2026138",
          date: "2026-12-01(二)",
          red: "02,14,19,21,24,27",
        },
      ],
    });

    await expect(fetchDrawPage(1, 30, fetcher)).rejects.toBeInstanceOf(
      OfficialSourceError,
    );
  });
});
