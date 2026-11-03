import { act, fireEvent, render, screen, within } from "@testing-library/react";
import type { ItineraryLeg, ItineraryStop, TimelineSegment, TravelItinerary } from "src/api/travelItinerary";
import "src/localization/i18n";
import ThemeProvider from "src/theme/ThemeProvider";
import { exampleItinerary } from "../mocks/exampleItinerary";
import { TravelTimeline } from "./TravelTimeline";
import type { PlannerSelection } from "../selection";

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

const renderTimeline = (value: TravelItinerary = itinerary, onSelect = vi.fn(), selection: PlannerSelection | null = null) => render(
  <ThemeProvider>
    <TravelTimeline itinerary={value} onSelect={onSelect} selection={selection} />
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

  test("render_WhenTimelineHasStayTravelGapAndWarnings_ShowsCompactSummariesAndDisclosedDetails", () => {
    const onSelect = vi.fn();
    renderTimeline(itinerary, onSelect);

    const stayRow = screen.getByTestId("timeline-entry-stay-0");
    expect(stayRow.textContent).toContain("Warsaw");
    expect(stayRow.textContent).toContain("2 h 0 min");
    const travelRow = screen.getByTestId("timeline-entry-travel-2");
    expect(travelRow).toBeTruthy();
    expect(travelRow.textContent).toContain("07:55");
    expect(travelRow.textContent).toContain("Tbilisi");
    expect(travelRow.textContent).toContain("3 h 45 min");
    expect(travelRow.textContent).not.toContain("14:40");
    expect(travelRow.textContent).not.toContain("Asia/Tbilisi");
    const gapRow = screen.getByTestId("timeline-entry-gap-1");
    expect(gapRow.textContent).toContain("Unplanned time");
    expect(gapRow.textContent).toContain("0 h 55 min");
    expect(gapRow.textContent).toContain("No stop or travel segment is planned for this interval.");
    expect(gapRow.textContent).not.toContain("Stop has no time zone");
    expect(screen.getByText("Stop has no time zone")).toBeTruthy();
    expect(screen.getByText("Transfer buffer is too short")).toBeTruthy();
    expect(screen.getAllByRole("alert")).toHaveLength(2);
    expect(window.getComputedStyle(gapRow).borderStyle).toBe("dashed");
    expect(screen.getByText("Transfer buffer is too short").closest('[role="alert"]')?.className).toContain("MuiAlert-colorError");

    const details = within(travelRow).getByRole("button", { name: "Show details" });
    expect(details.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(details);

    expect(details.getAttribute("aria-expanded")).toBe("true");
    expect(travelRow.textContent).toContain("14:40");
    expect(travelRow.textContent).toContain("Europe/Warsaw");
    expect(travelRow.textContent).toContain("Asia/Tbilisi");
    expect(screen.getByTestId("mode-icon-Flight")).toBeTruthy();
    expect(onSelect).not.toHaveBeenCalled();

    const gapDetails = within(gapRow).getByRole("button", { name: /details/i });
    fireEvent.click(gapDetails);
    expect(gapRow.textContent).toContain("07:00 (Europe/Warsaw) to 07:55 (Europe/Warsaw)");
  });

  test("render_WhenLocalDayGroupsDifferFromInstants_SortsCardsAndNowByInstant", () => {
    const tokyoEarly: ItineraryStop = { ...warsaw, id: "tokyo-early", name: "Tokyo early", timeZoneId: "Asia/Tokyo" };
    const tbilisiMiddle: ItineraryStop = { ...tbilisi, id: "tbilisi-middle", name: "Tbilisi middle" };
    const tokyoLate: ItineraryStop = { ...warsaw, id: "tokyo-late", name: "Tokyo late", timeZoneId: "Asia/Tokyo" };
    const crossZoneItinerary: TravelItinerary = {
      ...itinerary,
      defaultTimeZoneId: "Asia/Tokyo",
      stops: [tokyoEarly, tbilisiMiddle, tokyoLate],
      legs: [],
      timeline: [
        { kind: "Stay", start: "2026-12-10T08:00:00+09:00", end: "2026-12-10T08:15:00+09:00", stopId: tokyoEarly.id, timeZoneId: "Asia/Tokyo" },
        { kind: "Stay", start: "2026-12-10T03:45:00+04:00", end: "2026-12-10T04:00:00+04:00", stopId: tbilisiMiddle.id, timeZoneId: "Asia/Tbilisi" },
        { kind: "Stay", start: "2026-12-10T09:00:00+09:00", end: "2026-12-10T09:15:00+09:00", stopId: tokyoLate.id, timeZoneId: "Asia/Tokyo" },
      ],
    };
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-09T23:50:00Z"));
    renderTimeline(crossZoneItinerary);

    const timeline = screen.getByRole("region", { name: "Trip timeline" });
    const items = Array.from(timeline.querySelectorAll<HTMLElement>("[data-testid^='timeline-entry-stay-'], [data-testid='timeline-now-marker']"));
    const cards = screen.getAllByTestId(/^timeline-entry-stay-/);
    const dayGroups = within(timeline).getAllByTestId("timeline-day-group");

    expect(cards.map((card) => card.getAttribute("data-testid"))).toEqual([
      "timeline-entry-stay-0", "timeline-entry-stay-1", "timeline-entry-stay-2",
    ]);
    expect(cards.map((card) => card.textContent?.match(/Tokyo early|Tbilisi middle|Tokyo late/)?.[0]))
      .toEqual(["Tokyo early", "Tbilisi middle", "Tokyo late"]);
    expect(cards[0].textContent).toContain("08:00");
    expect(cards[1].textContent).toContain("03:45");
    expect(dayGroups.map((group) => [group.getAttribute("data-date-key"), group.getAttribute("data-time-zone-id")]))
      .toEqual([
        ["2026-12-10", "Asia/Tokyo"],
        ["2026-12-10", "Asia/Tbilisi"],
        ["2026-12-10", "Asia/Tokyo"],
      ]);
    expect(items.map((item) => item.getAttribute("data-testid"))).toEqual([
      "timeline-entry-stay-0", "timeline-now-marker", "timeline-entry-stay-1", "timeline-entry-stay-2",
    ]);
    expect(screen.queryByTestId("timeline-rail")).toBeNull();
  });

  test("render_WhenTimelineIsVertical_GroupsDatesWithoutAxisScrollControls", () => {
    renderTimeline();
    const timeline = screen.getByRole("region", { name: "Trip timeline" });
    const dayGroups = within(timeline).getAllByTestId("timeline-day-group");
    const entries = within(timeline).getAllByTestId(/^timeline-entry-/);

    expect(dayGroups.map((group) => [group.getAttribute("data-date-key"), group.getAttribute("data-time-zone-id")]))
      .toEqual([
        ["2026-12-10", "Europe/Warsaw"],
        ["2026-12-10", "Asia/Tbilisi"],
        ["2026-12-10", "Europe/Warsaw"],
      ]);
    expect(entries.map((entry) => entry.getAttribute("data-testid"))).toEqual([
      "timeline-entry-stay-0",
      "timeline-entry-gap-1",
      "timeline-entry-travel-2",
      "timeline-entry-stay-3",
      "timeline-entry-stay-4",
    ]);
    expect(screen.queryByTestId("timeline-rail")).toBeNull();
    expect(screen.queryByRole("button", { name: "Scroll timeline left" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Scroll timeline right" })).toBeNull();
  });

  test("render_WhenNowIsInsideSingleEntry_ShowsMarkerWithoutAxisControls", () => {
    const singleEntryItinerary: TravelItinerary = {
      ...itinerary,
      legs: [],
      timeline: [{ kind: "Stay", start: "2026-12-10T09:00:00+01:00", end: "2026-12-10T11:00:00+01:00", stopId: warsaw.id }],
    };
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-10T09:30:00+01:00"));
    renderTimeline(singleEntryItinerary);

    expect(screen.getByTestId("timeline-now-marker")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Scroll timeline left" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Scroll timeline right" })).toBeNull();
  });

  test("render_WhenOnlyOneTimelineItemIsPresent_HidesNoLongerRelevantAxisControls", () => {
    const singleEntryItinerary: TravelItinerary = {
      ...itinerary,
      legs: [],
      timeline: [{ kind: "Stay", start: "2026-12-10T09:00:00+01:00", end: "2026-12-10T11:00:00+01:00", stopId: warsaw.id }],
    };
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-02T09:30:00+01:00"));
    renderTimeline(singleEntryItinerary);

    expect(screen.queryByTestId("timeline-now-marker")).toBeNull();
    expect(screen.queryByTestId("timeline-rail")).toBeNull();
    expect(screen.queryByRole("button", { name: "Scroll timeline left" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Scroll timeline right" })).toBeNull();
  });

  test("render_WhenLabelsAreLong_WrapsSummaryWithoutTruncatingSelectionName", () => {
    const longStayName = "Hotel-" + "NorthWing".repeat(16);
    const longDestinationName = "Museum-" + "HistoricDistrict".repeat(12);
    const longStay = { ...warsaw, id: "long-stay", name: longStayName };
    const longDestination = { ...tbilisi, id: "long-destination", name: longDestinationName };
    const longLeg = { ...flight, fromStopId: longStay.id, toStopId: longDestination.id };
    const longLabelItinerary: TravelItinerary = {
      ...itinerary,
      stops: [longStay, longDestination],
      legs: [longLeg],
      timeline: [
        { kind: "Stay", start: "2026-12-10T05:00:00+01:00", end: "2026-12-10T07:00:00+01:00", stopId: longStay.id },
        { kind: "Travel", start: longLeg.departAt, end: longLeg.arriveAt, legId: longLeg.id },
        { kind: "Stay", start: "2026-12-10T16:00:00+01:00", end: "2026-12-10T17:00:00+01:00", stopId: longStay.id },
      ],
    };
    renderTimeline(longLabelItinerary);

    const staySummary = within(screen.getByTestId("timeline-entry-stay-0")).getByTestId("timeline-summary");
    const travelCard = screen.getByTestId("timeline-entry-travel-1");
    const travelSummary = within(travelCard).getByTestId("timeline-summary");
    const stayDetails = within(screen.getByTestId("timeline-entry-stay-0")).getByRole("button", { name: "Show details" });

    expect(staySummary.textContent).toContain(longStayName);
    expect(travelSummary.textContent).toContain(longDestinationName);
    expect(window.getComputedStyle(staySummary).overflowWrap).toBe("anywhere");
    expect(window.getComputedStyle(travelSummary).overflowWrap).toBe("anywhere");
    expect(within(travelCard).getByRole("button", { name: new RegExp("Select travel to " + longDestinationName + ".*07:55.*3 h 45 min") })).toBeTruthy();
    const staySelectionNames = screen.getAllByRole("button", { name: new RegExp("Select stay at " + longStayName) })
      .map((button) => button.getAttribute("aria-label"));
    expect(staySelectionNames).toHaveLength(2);
    expect(staySelectionNames[0]).toContain("05:00");
    expect(staySelectionNames[0]).toContain("Stay duration: 2 h 0 min");
    expect(staySelectionNames[1]).toContain("16:00");
    expect(staySelectionNames[1]).toContain("Stay duration: 1 h 0 min");
    expect(staySelectionNames[0]).not.toBe(staySelectionNames[1]);

    fireEvent.click(stayDetails);
    const stayDetailName = within(screen.getByTestId("timeline-entry-stay-0")).getByTestId("timeline-detail-name");
    expect(stayDetailName.textContent).toContain(longStayName);
    expect(window.getComputedStyle(stayDetailName).overflowWrap).toBe("anywhere");
  });

  test("render_WhenStayCrossesLocalMidnight_DisclosesContinuationOnNextDay", () => {
    const overnightItinerary: TravelItinerary = {
      ...itinerary,
      legs: [],
      timeline: [{ kind: "Stay", start: "2026-12-10T22:00:00+01:00", end: "2026-12-11T02:00:00+01:00", stopId: warsaw.id }],
    };
    renderTimeline(overnightItinerary);

    const nextDay = screen.getAllByTestId("timeline-day-group").find((group) => group.getAttribute("data-date-key") === "2026-12-11");
    expect(nextDay).toBeTruthy();
    const continuation = within(nextDay!).getByTestId("timeline-entry-stay-0");
    expect(continuation.textContent).not.toContain("Continued from an earlier day");
    fireEvent.click(within(continuation).getByRole("button", { name: "Show details" }));
    expect(continuation.textContent).toContain("Continued from an earlier day");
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
    fireEvent.click(screen.getByRole("button", { name: "Trip totals" }));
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
    fireEvent.click(screen.getByRole("button", { name: "Trip totals" }));
    const totalsText = screen.getByTestId("timeline-totals").textContent?.replace(/\u00a0/g, " ") ?? "";

    expect(totalsText).toContain("Flight: KWD 1.234");
    expect(totalsText).toContain("Transfer: JPY 1,234");
    expect(totalsText).toContain("Flight: PLN 249.90");
  });

  test("selectStay_WhenClicked_ReportsStopSelection", () => {
    const onSelect = vi.fn();
    renderTimeline(itinerary, onSelect);

    fireEvent.click(screen.getByRole("button", { name: /Select stay at Warsaw.*05:00.*2 h 0 min/ }));

    expect(onSelect).toHaveBeenCalledWith({ type: "stop", id: warsaw.id });
  });

  test("selectTravel_WhenClicked_ReportsLegSelection", () => {
    const onSelect = vi.fn();
    renderTimeline(itinerary, onSelect);

    fireEvent.click(screen.getByRole("button", { name: /Select travel to Tbilisi.*07:55.*3 h 45 min/ }));

    expect(onSelect).toHaveBeenCalledWith({ type: "leg", id: flight.id });
  });

  test("selectGap_WhenNativeButtonIsFocusedAndActivated_ReportsNearestStopAndSelectedState", () => {
    const onSelect = vi.fn();
    renderTimeline(itinerary, onSelect, { type: "stop", id: warsaw.id });
    const gap = screen.getByRole("button", { name: /Select nearest stop: Warsaw.*07:00.*0 h 55 min/ });

    expect(gap.tagName).toBe("BUTTON");
    expect(gap.tabIndex).toBe(0);
    expect(gap.getAttribute("aria-pressed")).toBe("true");
    gap.focus();
    fireEvent.click(gap);

    expect(document.activeElement).toBe(gap);
    expect(onSelect).toHaveBeenCalledWith({ type: "stop", id: warsaw.id });
  });

  test("render_WhenTotalsAreIncluded_StartsCollapsedAndExpandsOnRequest", () => {
    renderTimeline();
    const summary = screen.getByRole("button", { name: "Trip totals" });

    expect(summary.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByTestId("timeline-totals")).toBeNull();
    fireEvent.click(summary);
    expect(screen.getByTestId("timeline-totals")).toBeTruthy();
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
