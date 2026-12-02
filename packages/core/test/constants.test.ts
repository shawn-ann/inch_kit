import { describe, expect, it } from "vitest";
import {
  ALL_BLUE_NUMBERS,
  ALL_RED_NUMBERS,
  BIG_SMALL_SPLIT,
  formatNumber,
} from "../src/constants";

describe("constants", () => {
  it("formats numbers to two digits", () => {
    expect(formatNumber(1)).toBe("01");
    expect(formatNumber(16)).toBe("16");
    expect(formatNumber(33)).toBe("33");
  });

  it("lists all red and blue numbers with boundaries", () => {
    expect(ALL_RED_NUMBERS).toHaveLength(33);
    expect(ALL_RED_NUMBERS[0]).toBe("01");
    expect(ALL_RED_NUMBERS.at(-1)).toBe("33");
    expect(ALL_BLUE_NUMBERS).toHaveLength(16);
    expect(ALL_BLUE_NUMBERS.at(-1)).toBe("16");
    expect(BIG_SMALL_SPLIT).toBe(17);
  });
});
