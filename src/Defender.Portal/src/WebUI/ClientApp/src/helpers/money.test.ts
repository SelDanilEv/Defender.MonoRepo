import { formatMinorUnits, majorToMinor, minorToMajor } from "./money";

describe("money", () => {
  test.each([
    ["12.5", 1250],
    ["12,34", 1234],
    [" 7 ", 700],
    [0.1, 10],
  ])("majorToMinor_WhenGivenMajorUnits_RoundsToMinorUnits", (input, expected) => {
    expect(majorToMinor(input)).toBe(expected);
  });

  test.each(["", "  ", "abc", "-1", -1, NaN, Infinity])("majorToMinor_WhenInvalid_ReturnsNull", (input) => {
    expect(majorToMinor(input)).toBeNull();
  });

  test.each([
    [100, "1.00"],
    [1250, "12.50"],
    [0, "0.00"],
  ])("minorToMajor_WhenGivenMinorUnits_UsesTwoDecimals", (input, expected) => {
    expect(minorToMajor(input)).toBe(expected);
  });

  test.each([null, undefined, NaN])("minorToMajor_WhenMissing_ReturnsEmpty", (input) => {
    expect(minorToMajor(input)).toBe("");
  });

  test.each([
    [1250, "$", "12.5 $"],
    [-500, "€", "-5 €"],
    [1250, undefined, "12.5"],
  ])("formatMinorUnits_WhenFormatted_KeepsShortestDecimals", (amount, unit, expected) => {
    expect(formatMinorUnits(amount, unit)).toBe(expected);
  });
});
