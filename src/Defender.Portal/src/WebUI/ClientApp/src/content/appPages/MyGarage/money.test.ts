import { describe, expect, test } from "vitest";

import { Currency } from "src/models/myGarage/CarModels";

import { majorToMinor, minorToMajor } from "src/helpers/money";
import { formatMinorCost } from "./helpers/cost";

describe("My Garage money helpers", () => {
  test.each([
    ["12.345", 1235],
    ["1,005", 100],
    [100, 10000],
  ])("majorToMinor_WhenGivenMajorUnits_RoundsToMinorUnits", (input, expected) => {
    expect(majorToMinor(input)).toBe(expected);
  });

  test("majorToMinor_WhenBlank_ReturnsNullPairValue", () => {
    expect(majorToMinor("  ")).toBeNull();
    expect(formatMinorCost(null, null)).toBe("");
    expect(formatMinorCost(undefined, undefined)).toBe("");
  });

  test("minorToMajor_WhenGivenOneUnit_UsesTwoDecimalPlaces", () => {
    expect(minorToMajor(100)).toBe("1.00");
    expect(formatMinorCost(1234, Currency.PLN)).toBe("12.34 zł");
    expect(minorToMajor(undefined)).toBe("");
    expect(formatMinorCost(0, Currency.PLN)).toBe("0.00 zł");
  });
});
