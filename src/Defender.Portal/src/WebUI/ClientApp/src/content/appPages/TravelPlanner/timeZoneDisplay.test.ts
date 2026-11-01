import { formatInZone, fromLocalInputValue, isValidTimeZone, toLocalInputValue } from "./timeZoneDisplay";

describe("timeZoneDisplay", () => {
  test("isValidTimeZone_WhenUnknownOrEmpty_ReturnsFalse", () => {
    expect(isValidTimeZone("Asia/Tbilisi")).toBe(true);
    expect(isValidTimeZone("Mars/Base")).toBe(false);
    expect(isValidTimeZone(null)).toBe(false);
  });

  test("toLocalInputValue_WhenInstantInTbilisi_ReturnsWallClockInThatZone", () => {
    expect(toLocalInputValue("2026-12-10T14:40:00+04:00", "Asia/Tbilisi")).toBe("2026-12-10T14:40");
    expect(toLocalInputValue("2026-12-10T14:40:00+04:00", "Europe/Warsaw")).toBe("2026-12-10T11:40");
  });

  test("fromLocalInputValue_WhenWallClockInZone_ReturnsIsoWithThatZoneOffset", () => {
    expect(fromLocalInputValue("2026-12-10T14:40", "Asia/Tbilisi")).toBe("2026-12-10T14:40:00+04:00");
    expect(fromLocalInputValue("2026-12-10T07:55", "Europe/Warsaw")).toBe("2026-12-10T07:55:00+01:00");
    expect(fromLocalInputValue("2026-07-10T07:55", "Europe/Warsaw")).toBe("2026-07-10T07:55:00+02:00");
  });

  test("fromLocalInputValue_WhenTextIsIncomplete_ReturnsNull", () => {
    expect(fromLocalInputValue("2026-12-10", "Asia/Tbilisi")).toBeNull();
  });

  test("formatInZone_WhenZoneKnown_IncludesZoneName", () => {
    expect(formatInZone("2026-12-10T14:40:00+04:00", "Asia/Tbilisi", "en")).toContain("GMT+4");
    expect(formatInZone(null, "Asia/Tbilisi", "en")).toBe("");
  });
});
