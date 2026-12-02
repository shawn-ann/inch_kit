import { describe, expect, it } from "vitest";
import type { Draw } from "@inchkit/core";
import { buildInitialPageData } from "./page-data";

function draw(index: number): Draw {
  return {
    issue: `2026${String(index).padStart(3, "0")}`,
    drawDate: new Date(Date.UTC(2026, 0, index)).toISOString().slice(0, 10),
    reds: ["02", "14", "19", "21", "24", "27"],
    blue: "10",
  };
}

describe("buildInitialPageData", () => {
  it("returns the latest 30 draws in descending order", () => {
    const draws = Array.from({ length: 35 }, (_, index) => draw(index + 1));

    const data = buildInitialPageData(draws, null, null);

    expect(data.initialDraws).toHaveLength(30);
    expect(data.initialDraws[0]?.issue).toBe("2026035");
    expect(data.initialDraws.at(-1)?.issue).toBe("2026006");
    expect(data.initialStats.range).toBe(30);
    expect(data.initialStats.sums).toHaveLength(30);
  });

  it("formats the last updated time in Asia/Shanghai", () => {
    const data = buildInitialPageData(
      [draw(1)],
      Date.UTC(2026, 11, 2, 10, 30),
      null,
    );

    expect(data.formattedUpdatedAt).toContain("2026");
    expect(data.formattedUpdatedAt).toContain("18:30");
  });

  it("keeps a null update time and passes through the sync error", () => {
    const data = buildInitialPageData([], null, "network down");

    expect(data.formattedUpdatedAt).toBeNull();
    expect(data.syncError).toBe("network down");
    expect(data.initialStats.range).toBe(30);
  });
});
