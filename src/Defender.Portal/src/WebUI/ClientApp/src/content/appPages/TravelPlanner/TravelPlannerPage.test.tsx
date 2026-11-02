import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";

import "src/localization/i18n";
import ThemeProvider from "src/theme/ThemeProvider";
import { ItineraryApiError, TravelItinerary, VERSION_CONFLICT_CODE, travelGeoApi, travelItineraryApi } from "src/api/travelItinerary";
import { exampleItinerary, exampleSearchResults } from "./mocks/exampleItinerary";
import { MAP_VISIBILITY_STORAGE_KEY } from "./hooks/useMapVisibility";
import TravelPlannerPage from "./TravelPlannerPage";

vi.mock("./components/PlannerMap", () => ({
  PlannerMap: ({ itinerary, pickMode, selection, onPick }: {
    itinerary: TravelItinerary;
    pickMode: string | null;
    selection: { type: string; id: string } | null;
    onPick: (p: { lat: number; lng: number }) => void;
  }) => (
    <button
      type="button"
      data-testid="map-mock"
      data-stops={itinerary.stops.length}
      data-pick={pickMode ?? ""}
      data-selection={selection ? `${selection.type}:${selection.id}` : ""}
      onClick={() => onPick({ lat: 41.7, lng: 44.8 })}
    >map</button>
  ),
}));

vi.mock("src/api/travelItinerary", async (importOriginal) => {
  const original = await importOriginal<typeof import("src/api/travelItinerary")>();
  return {
    ...original,
    travelItineraryApi: {
      get: vi.fn(),
      addStop: vi.fn(),
      addLeg: vi.fn(),
      updateStop: vi.fn(),
      removeStop: vi.fn(),
      reorderStops: vi.fn(),
      updateLeg: vi.fn(),
      removeLeg: vi.fn(),
      computeLegRoute: vi.fn(),
      addPlace: vi.fn(),
      updatePlace: vi.fn(),
      removePlace: vi.fn(),
      replace: vi.fn(),
    },
    travelGeoApi: { search: vi.fn(), reverse: vi.fn(), route: vi.fn() },
  };
});

const api = vi.mocked(travelItineraryApi);
const geo = vi.mocked(travelGeoApi);

const renderPage = (state?: { eventTitle: string }) => render(
  <ThemeProvider>
    <MemoryRouter initialEntries={[{ pathname: "/travel-calendar/event-1/planner", state }]}>
      <Routes><Route path="/travel-calendar/:eventId/planner" element={<TravelPlannerPage />} /></Routes>
    </MemoryRouter>
  </ThemeProvider>);

const findStopName = async (row: number, name: string) => {
  const stopRow = await screen.findByTestId(`stop-row-${row}`);
  return within(stopRow).findByText(name);
};

const stubDesktopViewport = () => {
  window.matchMedia = ((query: string) => ({
    matches: query.includes("min-width"),
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
    onchange: null,
  })) as unknown as typeof window.matchMedia;
};

describe("TravelPlannerPage", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    window.localStorage.setItem(MAP_VISIBILITY_STORAGE_KEY, "true");
    api.get.mockResolvedValue(exampleItinerary);
  });

  afterEach(() => {
    window.localStorage.clear();
    Reflect.deleteProperty(window, "matchMedia");
  });

  test("render_WhenItineraryLoads_ShowsStopsAndPassesThemToTheMap", async () => {
    renderPage();

    expect(await findStopName(2, "Warsaw Chopin Airport (WAW)")).toBeTruthy();
    expect(api.get).toHaveBeenCalledWith("event-1", expect.anything());
    expect(screen.getByTestId("map-mock").getAttribute("data-stops")).toBe("4");
  });

  test("render_WhenTimelineSelectionChanges_SharesSelectionWithStopListAndMap", async () => {
    const stop = exampleItinerary.stops[0];
    const leg = exampleItinerary.legs[0];
    api.get.mockResolvedValueOnce({
      ...exampleItinerary,
      timeline: [
        { kind: "Stay", start: "2026-12-10T04:00:00Z", end: "2026-12-10T04:30:00Z", stopId: stop.id },
        { kind: "Travel", start: "2026-12-10T05:00:00Z", end: "2026-12-10T05:35:00Z", legId: leg.id },
      ],
    });
    renderPage();

    const staySelection = await screen.findByRole("button", { name: `Select stay at ${stop.name}` });
    const travelSelection = screen.getByRole("button", { name: `Select travel to ${exampleItinerary.stops[1].name}` });
    const map = screen.getByTestId("map-mock");

    fireEvent.click(staySelection);
    expect(map.getAttribute("data-selection")).toBe(`stop:${stop.id}`);
    fireEvent.click(travelSelection);
    expect(map.getAttribute("data-selection")).toBe(`leg:${leg.id}`);
    fireEvent.click(screen.getByText("Hotel in Tbilisi"));
    expect(map.getAttribute("data-selection")).toBe(`stop:${exampleItinerary.stops[3].id}`);
  });

  test("search_WhenDebouncedPlannerLookupRuns_RequestsAutocomplete", async () => {
    geo.search.mockResolvedValue([]);
    renderPage();
    await findStopName(4, "Hotel in Tbilisi");

    const input = screen.getByRole("combobox");
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "Tbilisi" } });

    await waitFor(() => expect(geo.search).toHaveBeenCalledWith("Tbilisi", expect.objectContaining({ limit: 5, autocomplete: true })));
  });

  test("render_WhenLoadFails_ShowsErrorWithRetry", async () => {
    api.get.mockRejectedValueOnce(new ItineraryApiError({ status: 500, detail: "boom" }));
    renderPage();

    expect(await screen.findByText("Could not load the itinerary")).toBeTruthy();
    api.get.mockResolvedValueOnce(exampleItinerary);
    fireEvent.click(screen.getByText("Retry"));
    expect(await findStopName(4, "Hotel in Tbilisi")).toBeTruthy();
  });

  test("pickOnMap_WhenStopModeAndMapClicked_ReverseGeocodesAddsStopThenLinksLegWithLatestVersion", async () => {
    const hotel = exampleItinerary.stops[3];
    const added: TravelItinerary = {
      ...exampleItinerary,
      version: 2,
      stops: [...exampleItinerary.stops, { id: "new-stop", order: 4, name: "Tbilisi", kind: "City", location: { lat: 41.7, lng: 44.8 } }],
    };
    geo.reverse.mockResolvedValue(exampleSearchResults[0]);
    api.addStop.mockResolvedValue(added);
    api.addLeg.mockResolvedValue({ ...added, version: 3 });
    renderPage();
    await findStopName(4, "Hotel in Tbilisi");

    fireEvent.click(screen.getByLabelText("Add stop on map"));
    fireEvent.click(screen.getByTestId("map-mock"));

    await waitFor(() => expect(api.addLeg).toHaveBeenCalled());
    expect(geo.reverse).toHaveBeenCalledWith({ lat: 41.7, lng: 44.8 });
    expect(api.addStop).toHaveBeenCalledWith("event-1", 1, expect.objectContaining({ name: "Tbilisi", location: { lat: 41.7, lng: 44.8 } }), expect.anything());
    expect(api.addLeg).toHaveBeenCalledWith("event-1", 2, expect.objectContaining({ fromStopId: hotel.id, toStopId: "new-stop", mode: "Transfer" }), expect.anything());
  });

  test("pickOnMap_WhenPlaceModeAndMapClicked_AddsPlace", async () => {
    geo.reverse.mockResolvedValue(exampleSearchResults[1]);
    api.addPlace.mockResolvedValue({ ...exampleItinerary, version: 2 });
    renderPage();
    await findStopName(4, "Hotel in Tbilisi");

    fireEvent.click(screen.getByLabelText("Add place on map"));
    fireEvent.click(screen.getByTestId("map-mock"));

    await waitFor(() => expect(api.addPlace).toHaveBeenCalled());
    expect(api.addPlace.mock.calls[0][2]).toEqual(expect.objectContaining({ name: "Warsaw", location: { lat: 41.7, lng: 44.8 } }));
  });

  test("removeStop_WhenVersionConflict_ShowsConflictAlertAndReloadsLatestItinerary", async () => {
    api.removeStop.mockRejectedValue(new ItineraryApiError({ status: 409, code: VERSION_CONFLICT_CODE, detail: "conflict", currentVersion: 5 }));
    renderPage();
    await findStopName(4, "Hotel in Tbilisi");
    api.get.mockResolvedValueOnce({ ...exampleItinerary, version: 5 });

    fireEvent.click(screen.getByLabelText("Remove stop Hotel in Tbilisi"));

    expect(await screen.findByText(/changed elsewhere/)).toBeTruthy();
    await waitFor(() => expect(api.get).toHaveBeenCalledTimes(2));
  });

  test("removeStop_WhenStopHasLegs_OffersCascadeDelete", async () => {
    api.removeStop.mockRejectedValueOnce(new ItineraryApiError({ status: 409, code: "TRAVEL_ITINERARY_STOP_HAS_LEGS", detail: "legs" }));
    api.removeStop.mockResolvedValueOnce({ ...exampleItinerary, version: 2 });
    renderPage();
    await findStopName(4, "Hotel in Tbilisi");

    fireEvent.click(screen.getByLabelText("Remove stop Hotel in Tbilisi"));
    fireEvent.click(await screen.findByText("Delete with legs"));

    await waitFor(() => expect(api.removeStop).toHaveBeenLastCalledWith("event-1", exampleItinerary.stops[3].id, 1, true, expect.anything()));
  });

  test("reorder_WhenStopDropped_CallsReorderWithCurrentVersion", async () => {
    api.reorderStops.mockResolvedValue({ ...exampleItinerary, version: 2 });
    renderPage();
    await findStopName(4, "Hotel in Tbilisi");

    fireEvent.dragStart(screen.getByTestId("stop-row-4"));
    fireEvent.drop(screen.getByTestId("stop-row-2"));

    await waitFor(() => expect(api.reorderStops).toHaveBeenCalled());
    const ids = exampleItinerary.stops.map((stop) => stop.id);
    expect(api.reorderStops).toHaveBeenCalledWith("event-1", 1, [ids[0], ids[3], ids[1], ids[2]], expect.anything());
  });

  test("editLeg_WhenSaved_UpdatesLegWithVersionAndClosesEditor", async () => {
    api.updateLeg.mockResolvedValue({ ...exampleItinerary, version: 2 });
    renderPage();
    await findStopName(4, "Hotel in Tbilisi");

    const airportRow = await screen.findByTestId("stop-row-2");
    fireEvent.click(within(airportRow.parentElement as HTMLElement).getByText("Flight"));
    fireEvent.change(screen.getByLabelText("Carrier"), { target: { value: "LOT" } });
    fireEvent.click(screen.getByText("Save"));

    await waitFor(() => expect(api.updateLeg).toHaveBeenCalled());
    expect(api.updateLeg.mock.calls[0][1]).toBe(exampleItinerary.legs[1].id);
    expect(api.updateLeg.mock.calls[0][2]).toBe(1);
    expect(api.updateLeg.mock.calls[0][3]).toEqual(expect.objectContaining({ carrier: "LOT", mode: "Flight" }));
    await waitFor(() => expect(screen.queryByLabelText("Edit leg")).toBeNull());
  });
  test("mapToggle_WhenClicked_HidesAndShowsMapAndRemembersTheChoice", async () => {
    const { unmount } = renderPage();
    await findStopName(4, "Hotel in Tbilisi");
    const pane = screen.getByTestId("planner-map-pane");
    expect(pane.hasAttribute("hidden")).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "Hide map" }));

    expect(pane.hasAttribute("hidden")).toBe(true);
    expect(screen.getByRole("button", { name: "Show map" }).getAttribute("aria-pressed")).toBe("false");
    expect(screen.queryByLabelText("Add stop on map")).toBeNull();
    expect(window.localStorage.getItem(MAP_VISIBILITY_STORAGE_KEY)).toBe("false");

    unmount();
    renderPage();
    await findStopName(4, "Hotel in Tbilisi");
    expect(screen.getByTestId("planner-map-pane").hasAttribute("hidden")).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "Show map" }));

    expect(screen.getByTestId("planner-map-pane").hasAttribute("hidden")).toBe(false);
    expect(window.localStorage.getItem(MAP_VISIBILITY_STORAGE_KEY)).toBe("true");
  });

  test("mapToggle_WhenNothingStoredOnMobile_StartsHidden", async () => {
    window.localStorage.clear();
    renderPage();
    await findStopName(4, "Hotel in Tbilisi");

    expect(screen.getByTestId("planner-map-pane").hasAttribute("hidden")).toBe(true);
    expect(screen.getByRole("button", { name: "Show map" })).toBeTruthy();
  });

  test("mapToggle_WhenNothingStoredOnDesktop_StartsShown", async () => {
    window.localStorage.clear();
    stubDesktopViewport();
    renderPage();
    await screen.findByRole("tab", { name: "Stops" });

    expect(screen.getByTestId("planner-map-pane").hasAttribute("hidden")).toBe(false);
    expect(screen.getByRole("button", { name: "Hide map" })).toBeTruthy();
  });

  test("render_WhenDesktopWithMap_ShowsPanelsAsTabsAndSwitchesBetweenThem", async () => {
    stubDesktopViewport();
    renderPage();

    expect(await screen.findByTestId("travel-timeline")).toBeTruthy();
    expect(screen.queryByTestId("stop-row-1")).toBeNull();

    fireEvent.click(screen.getByRole("tab", { name: "Stops" }));
    expect(await findStopName(4, "Hotel in Tbilisi")).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: "Trip totals" }));
    expect(screen.getByTestId("timeline-totals")).toBeTruthy();
  });

  test("render_WhenDesktopWithoutMap_ShowsStopsTimelineAndTotalsSideBySide", async () => {
    window.localStorage.setItem(MAP_VISIBILITY_STORAGE_KEY, "false");
    stubDesktopViewport();
    renderPage();

    expect(await findStopName(4, "Hotel in Tbilisi")).toBeTruthy();
    expect(screen.getByTestId("travel-timeline")).toBeTruthy();
    expect(screen.getByTestId("timeline-totals")).toBeTruthy();
    expect(screen.queryByRole("tab")).toBeNull();
  });

  test("render_WhenLoaded_ShowsOutboundReturnAndLocalLegend", async () => {
    renderPage();
    await findStopName(4, "Hotel in Tbilisi");
    const legend = screen.getByTestId("leg-direction-legend");

    expect(within(legend).getByText("Outbound")).toBeTruthy();
    expect(within(legend).getByText("Return")).toBeTruthy();
    expect(within(legend).getByText("Local")).toBeTruthy();
  });

  test("editStop_WhenStopSelected_OpensEditorInDrawerAndClosesOnClose", async () => {
    renderPage();
    await findStopName(4, "Hotel in Tbilisi");

    fireEvent.click(await findStopName(4, "Hotel in Tbilisi"));
    const drawer = screen.getByTestId("editor-drawer");
    expect(within(drawer).getByLabelText("Edit stop")).toBeTruthy();

    fireEvent.click(within(drawer).getByText("Close"));
    await waitFor(() => expect(screen.queryByLabelText("Edit stop")).toBeNull());
  });

  test("header_WhenEventTitleIsInRouteState_ShowsItAsHeadingWithTripPlannerLabel", async () => {
    renderPage({ eventTitle: "Rome" });
    await findStopName(4, "Hotel in Tbilisi");

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Rome");
    expect(screen.getByText("Trip planner")).toBeTruthy();
  });

  test("header_WhenNoEventTitle_FallsBackToTripPlannerHeading", async () => {
    renderPage();
    await findStopName(4, "Hotel in Tbilisi");

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Trip planner");
  });
});
