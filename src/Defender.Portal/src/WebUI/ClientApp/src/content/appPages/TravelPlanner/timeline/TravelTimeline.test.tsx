import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ItineraryLeg, ItineraryStop, TimelineSegment, TravelItinerary } from "src/api/travelItinerary";
import "src/localization/i18n";
import ThemeProvider from "src/theme/ThemeProvider";
import { exampleItinerary } from "../mocks/exampleItinerary";
import { TravelTimeline } from "./TravelTimeline";

const warsaw: ItineraryStop = {
  id: "warsaw-city",
  order: 0,
  name: "Warsaw",
  kind: "City",
  location: { lat: 52.2297, lng: 21.0122 },
  timeZoneId: "Europe/Warsaw",
};

const hotel: ItineraryStop = {
  id: "warsaw-hotel",
  order: 1,
  name: "Warsaw Hotel",
  kind: "Hotel",
  location: { lat: 52.2297, lng: 21.0122 },
  address: "Warsaw, Poland",
  timeZoneId: "Europe/Warsaw",
};

const tbilisi: ItineraryStop = {
  id: "tbilisi-city",
  order: 2,
  name: "Tbilisi",
  kind: "City",
  location: { lat: 41.6938, lng: 44.8015 },
  timeZoneId: "Asia/Tbilisi",
};

const flight: ItineraryLeg = {
  id: "flight",
  fromStopId: warsaw.id,
  toStopId: tbilisi.id,
  mode: "Flight",
  departAt: "2026-12-10T07:55:00+01:00",
  arriveAt: "2026-12-10T14:40:00+04:00",
  costAmount: 249.9,
  currencyCode: "PLN",
  routeSource: "GreatCircle",
  status: "Booked",
};

const transfer: ItineraryLeg = {
  ...flight,
  id: "transfer",
  fromStopId: tbilisi.id,
  toStopId: hotel.id,
  mode: "Transfer",
  costAmount: 60,
  currencyCode: "GEL",
};

const timeline: TimelineSegment[] = [
  { kind: "Stay", start: "2026-12-10T05:00:00+01:00", end: "2026-12-10T07:00:00+01:00", stopId: warsaw.id },
  { kind: "Gap", start: "2026-12-10T07:00:00+01:00", end: "2026-12-10T07:55:00+01:00" },
  { kind: "Travel", start: "2026-12-10T07:55:00+01:00", end: "2026-12-10T14:40:00+04:00", legId: flight.id },
  { kind: "Stay", start: "2026-12-10T19:30:00+04:00", end: "2026-12-10T21:00:00+04:00", stopId: tbilisi.id },
  { kind: "Stay", start: "2026-12-11T00:00:00+04:00", end: "2026-12-11T03:00:00+04:00", stopId: hotel.id },
];

const travelSecondsInTimeline = timeline
  .filter((segment) => segment.kind === "Travel")
  .reduce((seconds, segment) => seconds + (Date.parse(segment.end) - Date.parse(segment.start)) / 1000, 0);

const itinerary: TravelItinerary = {
  ...exampleItinerary,
  defaultTimeZoneId: "Europe/Warsaw",
  stops: [warsaw, hotel, tbilisi],
  legs: [flight, transfer],
  timeline,
  warnings: [
    { code: "MissingTimeZone", severity: "Warning", messageKey: "travel.warning.missingTimeZone", stopIds: [warsaw.id], legIds: [] },
    { code: "TransferBufferTooShort", severity: "Error", messageKey: "travel.warning.transferBufferTooShort", stopIds: [], legIds: [flight.id] },
  ],
  totals: {
    totalDistanceMeters: 0,
    transitSeconds: 13_500,
    staySeconds: 0,
    gapSeconds: 0,
    byMode: [],
    costByCurrency: [],
  },
};

const renderTimeline = (value: TravelItinerary = itinerary, onSelect = vi.fn()) => render(
  <ThemeProvider>
    <TravelTimeline itinerary={value} onSelect={onSelect} />
  </ThemeProvider>,
);

describe("TravelTimeline", () => {
  afterEach(() => vi.useRealTimers());

  test("exampleItinerary_WhenMocked_HasConsistentTimelineTotalsAndReferences", () => {
    const secondsFor = (kind: TimelineSegment["kind"]) => exampleItinerary.timeline
      .filter((segment) => segment.kind === kind)
      .reduce((seconds, segment) => seconds + (Date.parse(segment.end) - Date.parse(segment.start)) / 1000, 0);
    const stopIds = new Set(exampleItinerary.stops.map((stop) => stop.id));
    const legIds = new Set(exampleItinerary.legs.map((leg) => leg.id));

    expect(exampleItinerary.timeline.length).toBeGreaterThan(0);
    expect(secondsFor("Travel")).toBe(exampleItinerary.totals.transitSeconds);
    expect(secondsFor("Stay")).toBe(exampleItinerary.totals.staySeconds);
    expect(secondsFor("Gap")).toBe(exampleItinerary.totals.gapSeconds);
    expect(exampleItinerary.totals.totalDistanceMeters)
      .toBe(exampleItinerary.legs.reduce((distance, leg) => distance + (leg.distanceMeters ?? 0), 0));
    expect(exampleItinerary.totals.byMode).toEqual([
      { mode: "Taxi", distanceMeters: 12000, durationSeconds: 2100, legCount: 1 },
      { mode: "Flight", distanceMeters: 2300000, durationSeconds: 13500, legCount: 1 },
      { mode: "Transfer", distanceMeters: 230000, durationSeconds: 14400, legCount: 1 },
    ]);
    expect(exampleItinerary.timeline.every((segment) =>
      (segment.kind === "Stay" ? Boolean(segment.stopId && stopIds.has(segment.stopId)) :
        segment.kind === "Travel" ? Boolean(segment.legId && legIds.has(segment.legId)) : true)))
      .toBe(true);
  });

  test("render_WhenTimelineHasStayTravelGapAndWarnings_ShowsLocalizedRowsAndSeverity", () => {
    renderTimeline();

    expect(screen.getByTestId("timeline-entry-stay-0")).toBeTruthy();
    expect(screen.getByTestId("timeline-entry-stay-0").textContent).toContain("Stay duration: 2 h 0 min");
    const travelRow = screen.getByTestId("timeline-entry-travel-2");
    expect(travelRow).toBeTruthy();
    expect(travelRow.textContent).toContain("07:55");
    expect(travelRow.textContent).toContain("14:40");
    expect(travelRow.textContent).toContain("Europe/Warsaw");
    expect(travelRow.textContent).toContain("Asia/Tbilisi");
    const gapRow = screen.getByTestId("timeline-entry-gap-1");
    expect(gapRow.textContent).toContain("Unplanned time");
    expect(gapRow.textContent).not.toContain("Stop has no time zone");
    expect(screen.getByTestId("mode-icon-Flight")).toBeTruthy();
    expect(screen.getByText("Stop has no time zone")).toBeTruthy();
    expect(screen.getByText("Transfer buffer is too short")).toBeTruthy();
    expect(screen.getAllByRole("alert")).toHaveLength(2);
    expect(window.getComputedStyle(gapRow).borderStyle).toBe("dashed");
    expect(screen.getByText("Transfer buffer is too short").closest('[role="alert"]')?.className).toContain("MuiAlert-colorError");
  });

  test("render_WhenMounted_DoesNotForwardLayoutPropsToDom", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      renderTimeline();
      expect(error).not.toHaveBeenCalled();
    } finally {
      error.mockRestore();
    }
  });

  test("render_WhenNowIsInsideTrip_ShowsMarkerAndTicksEveryMinute", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-10T08:59:30Z"));
    renderTimeline();

    expect(screen.getByTestId("timeline-now-marker")).toBeTruthy();
    expect(screen.getByTestId("timeline-now-time").textContent).toBe("09:59 (Europe/Warsaw)");

    act(() => vi.advanceTimersByTime(60_000));

    expect(screen.getByTestId("timeline-now-time").textContent).toBe("10:00 (Europe/Warsaw)");
  });

  test("render_WhenTotalsHaveCitiesStopsTransitAndCosts_ShowsEachWithoutCurrencyConversion", () => {
    renderTimeline();
    const totals = screen.getByTestId("timeline-totals");

    expect(totals.textContent).toContain("Warsaw");
    expect(totals.textContent).toContain("Tbilisi");
    expect(totals.textContent).toContain("Warsaw Hotel");
    expect(totals.textContent).toContain("3 h 45 min");
    expect(totals.textContent).toContain("PLN");
    expect(totals.textContent).toContain("GEL");
    expect(totals.textContent).toContain("249.90");
    expect(totals.textContent).toContain("60.00");
  });

  test("fixture_WhenTransitTotalIsSet_MatchesTravelIntervalDuration", () => {
    expect(itinerary.totals.transitSeconds).toBe(travelSecondsInTimeline);
  });

  test("render_WhenCurrencyPrecisionVaries_PreservesCurrencyDigits", () => {
    renderTimeline({
      ...itinerary,
      legs: [
        { ...flight, id: "kwd-flight", costAmount: 1.234, currencyCode: "KWD" },
        { ...transfer, id: "jpy-transfer", costAmount: 1234, currencyCode: "JPY" },
        { ...flight, id: "pln-flight", costAmount: 249.9, currencyCode: "PLN" },
      ],
    });
    const totalsText = screen.getByTestId("timeline-totals").textContent?.replace(/\u00a0/g, " ") ?? "";

    expect(totalsText).toContain("Flight: KWD 1.234");
    expect(totalsText).toContain("Transfer: JPY 1,234");
    expect(totalsText).toContain("Flight: PLN 249.90");
  });

  test("selectStay_WhenClicked_ReportsStopSelection", () => {
    const onSelect = vi.fn();
    renderTimeline(itinerary, onSelect);

    fireEvent.click(screen.getByRole("button", { name: "Select stay at Warsaw" }));

    expect(onSelect).toHaveBeenCalledWith({ type: "stop", id: warsaw.id });
  });

  test("selectTravel_WhenClicked_ReportsLegSelection", () => {
    const onSelect = vi.fn();
    renderTimeline(itinerary, onSelect);

    fireEvent.click(screen.getByRole("button", { name: "Select travel to Tbilisi" }));

    expect(onSelect).toHaveBeenCalledWith({ type: "leg", id: flight.id });
  });

  test("render_WhenTimelineIsEmpty_ShowsEmptyState", () => {
    renderTimeline({ ...itinerary, timeline: [] });

    expect(screen.getByText("No timeline entries yet")).toBeTruthy();
  });

  test("render_WhenLegsAreClassified_MarksTravelEntriesWithTheirDirection", () => {
    const returnLeg: ItineraryLeg = { ...transfer, id: "return-leg", fromStopId: hotel.id, toStopId: tbilisi.id, departAt: "2026-12-14T10:00:00+04:00" };
    renderTimeline({
      ...itinerary,
      legs: [flight, transfer, returnLeg],
      timeline: [
        { kind: "Travel", start: "2026-12-10T07:55:00+01:00", end: "2026-12-10T14:40:00+04:00", legId: flight.id },
        { kind: "Travel", start: "2026-12-14T10:00:00+04:00", end: "2026-12-14T12:00:00+04:00", legId: returnLeg.id },
      ],
    });

    expect(screen.getByTestId("timeline-entry-travel-0").getAttribute("data-direction")).toBe("outbound");
    expect(screen.getByTestId("timeline-entry-travel-1").getAttribute("data-direction")).toBe("return");
  });
});
