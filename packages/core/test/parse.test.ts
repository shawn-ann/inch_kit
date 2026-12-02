import { describe, expect, it } from "vitest";
import { DrawValidationError, normalizeDraws, parseDrawRecord } from "../src/parse";
import type { OfficialDrawRecord } from "../src/types";

const validRecord: OfficialDrawRecord = {
  code: "2026138",
  date: "2026-12-01(二)",
  red: "27,02,14,19,21,24",
  blue: "10",
};

describe("parseDrawRecord", () => {
  it("parses a valid record, strips the weekday and sorts reds", () => {
    expect(parseDrawRecord(validRecord)).toEqual({
      issue: "2026138",
      drawDate: "2026-12-01",
      reds: ["02", "14", "19", "21", "24", "27"],
      blue: "10",
    });
  });

  it("accepts boundary numbers 01, 33 and blue 16", () => {
    expect(
      parseDrawRecord({
        code: "2026001",
        date: "2026-01-01(四)",
        red: "33,01,16,17,02,03",
        blue: "16",
      }),
    ).toEqual({
      issue: "2026001",
      drawDate: "2026-01-01",
      reds: ["01", "02", "03", "16", "17", "33"],
      blue: "16",
    });
  });

  it("rejects a duplicated red ball", () => {
    expect(() =>
      parseDrawRecord({ ...validRecord, red: "02,02,14,19,21,24" }),
    ).toThrow(DrawValidationError);
  });

  it("rejects out-of-range red balls", () => {
    expect(() =>
      parseDrawRecord({ ...validRecord, red: "00,02,14,19,21,34" }),
    ).toThrow(DrawValidationError);
  });

  it("rejects the wrong number of red balls", () => {
    expect(() =>
      parseDrawRecord({ ...validRecord, red: "02,14,19,21,24" }),
    ).toThrow(DrawValidationError);
    expect(() =>
      parseDrawRecord({ ...validRecord, red: "02,14,19,21,24,27,28" }),
    ).toThrow(DrawValidationError);
  });

  it("rejects an out-of-range blue ball", () => {
    expect(() => parseDrawRecord({ ...validRecord, blue: "00" })).toThrow(
      DrawValidationError,
    );
    expect(() => parseDrawRecord({ ...validRecord, blue: "17" })).toThrow(
      DrawValidationError,
    );
  });

  it("rejects an invalid issue format", () => {
    expect(() => parseDrawRecord({ ...validRecord, code: "202613" })).toThrow(
      DrawValidationError,
    );
    expect(() => parseDrawRecord({ ...validRecord, code: "abcdefg" })).toThrow(
      DrawValidationError,
    );
  });

  it("rejects an invalid date", () => {
    expect(() =>
      parseDrawRecord({ ...validRecord, date: "2026-13-01(二)" }),
    ).toThrow(DrawValidationError);
    expect(() =>
      parseDrawRecord({ ...validRecord, date: "not-a-date" }),
    ).toThrow(DrawValidationError);
  });
});

describe("normalizeDraws", () => {
  it("deduplicates by issue keeping the last record and sorts ascending", () => {
    const result = normalizeDraws([
      { ...validRecord, code: "2026138", blue: "10" },
      {
        code: "2026136",
        date: "2026-11-26(四)",
        red: "09,11,22,27,30,33",
        blue: "05",
      },
      { ...validRecord, code: "2026138", blue: "11" },
    ]);

    expect(result.map((draw) => draw.issue)).toEqual(["2026136", "2026138"]);
    expect(result[1]?.blue).toBe("11");
  });
});
