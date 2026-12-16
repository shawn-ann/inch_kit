import { describe, expect, it } from "vitest";
import { PRIZE_LEVEL_LABELS, judgeDraw } from "../src/winning";

const draw = {
  reds: ["01", "02", "03", "04", "05", "06"],
  blue: "07",
};

function pick(reds: string[], blue = "08") {
  return { reds, blue };
}

describe("judgeDraw", () => {
  it.each([
    [["01", "02", "03", "04", "05", "06"], "07", 1],
    [["01", "02", "03", "04", "05", "06"], "08", 2],
    [["01", "02", "03", "04", "05", "09"], "07", 3],
    [["01", "02", "03", "04", "05", "09"], "08", 4],
    [["01", "02", "03", "04", "09", "10"], "07", 4],
    [["01", "02", "03", "04", "09", "10"], "08", 5],
    [["01", "02", "03", "09", "10", "11"], "07", 5],
    [["01", "02", "09", "10", "11", "12"], "07", 6],
    [["01", "09", "10", "11", "12", "13"], "07", 6],
    [["09", "10", "11", "12", "13", "14"], "07", 6],
  ] as const)(
    "judges %j + blue %s as level %s",
    (reds, blue, level) => {
      expect(judgeDraw(pick([...reds], blue), draw).level).toBe(level);
    },
  );

  it.each([
    [["01", "02", "03", "09", "10", "11"], "08"],
    [["01", "02", "09", "10", "11", "12"], "08"],
    [["01", "09", "10", "11", "12", "13"], "08"],
    [["09", "10", "11", "12", "13", "14"], "08"],
  ] as const)(
    "judges %j + blue %s as no prize",
    (reds, blue) => {
      expect(judgeDraw(pick([...reds], blue), draw).level).toBeNull();
    },
  );

  it("returns sorted hit reds and hit counts", () => {
    const result = judgeDraw(
      pick(["06", "02", "03", "09", "01", "10"], "07"),
      draw,
    );

    expect(result).toEqual({
      level: 4,
      redHits: ["01", "02", "03", "06"],
      redHitCount: 4,
      blueHit: true,
    });
  });

  it("does not care about number order in either array", () => {
    const result = judgeDraw(
      pick(["04", "03", "02", "01", "09", "10"], "08"),
      { reds: ["06", "05", "04", "03", "02", "01"], blue: "07" },
    );

    expect(result).toEqual({
      level: 5,
      redHits: ["01", "02", "03", "04"],
      redHitCount: 4,
      blueHit: false,
    });
  });

  it("exposes Chinese prize labels", () => {
    expect(PRIZE_LEVEL_LABELS).toEqual({
      1: "一等奖",
      2: "二等奖",
      3: "三等奖",
      4: "四等奖",
      5: "五等奖",
      6: "六等奖",
    });
  });
});
