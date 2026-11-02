import { formatTripDateRange, getTripDateRange } from "./tripDates";
import { exampleItinerary as rome } from "./mocks/exampleItinerary";

describe("tripDates", () => {
  test("getTripDateRange_WhenStopsAndLegsHaveTimes_ReturnsEarliestAndLatestInstant", () => {
    const range = getTripDateRange(rome);

    expect(range?.start.toISOString()).toBe("2026-12-10T04:00:00.000Z");
    expect(range?.end.toISOString()).toBe("2026-12-14T07:00:00.000Z");
  });

  test("getTripDateRange_WhenNothingIsScheduled_ReturnsNull", () => {
    expect(getTripDateRange({ stops: rome.stops.map((stop) => ({ ...stop, arriveAt: null, departAt: null })), legs: [] })).toBeNull();
  });

  test("formatTripDateRange_WhenRangeSpansDays_JoinsBothEnds", () => {
    const range = getTripDateRange(rome)!;

    expect(formatTripDateRange(range, "en", "Europe/Warsaw", (start, end) => `${start} to ${end}`)).toBe("Dec 10, 2026 to Dec 14, 2026");
  });

  test("formatTripDateRange_WhenRangeIsOneDay_ReturnsSingleDate", () => {
    const day = new Date("2026-12-10T08:00:00Z");

    expect(formatTripDateRange({ start: day, end: day }, "en", "Europe/Warsaw", () => "joined")).toBe("Dec 10, 2026");
  });
});
