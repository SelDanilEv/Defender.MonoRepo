import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { configureStore } from "@reduxjs/toolkit";
import { MemoryRouter, Route, Routes } from "react-router";
import { Provider } from "react-redux";

import "src/localization/i18n";
import ThemeProvider from "src/theme/ThemeProvider";
import { ItineraryApiError, TravelItinerary, VERSION_CONFLICT_CODE, travelGeoApi, travelItineraryApi } from "src/api/travelItinerary";
import { exampleItinerary, exampleSearchResults } from "./mocks/exampleItinerary";
import { MAP_VISIBILITY_STORAGE_KEY } from "./hooks/useMapVisibility";
import TravelPlannerPage from "./TravelPlannerPage";
import { GAP_VISIBILITY_STORAGE_KEY } from "./hooks/useStoredVisibility";

vi.setConfig({ testTimeout: 20_000 });

vi.mock("./components/PlannerMap", () => ({
  PlannerMap: ({ itinerary, pickMode, selection, draft, connectingFromStopId, onPick, onSelect, onConnectStop }: {
    itinerary: TravelItinerary;
    pickMode: string | null;
    selection: { type: string; id: string } | null;
    draft: { type: "stop" | "place"; name: string; location: { lat: number; lng: number } } | { type: "leg"; from: { lat: number; lng: number }; to: { lat: number; lng: number } } | null;
    connectingFromStopId: string | null;
    onPick: (p: { lat: number; lng: number }) => void;
    onSelect: (selection: { type: string; id: string }) => void;
    onConnectStop?: (stopId: string) => void;
  }) => (
    <div
      data-testid="planner-map-state"
      data-draft-type={draft?.type ?? ""}
      data-draft-lat={draft && draft.type !== "leg" ? draft.location.lat : ""}
      data-draft-lng={draft && draft.type !== "leg" ? draft.location.lng : ""}
      data-draft-from-lat={draft?.type === "leg" ? draft.from.lat : ""}
      data-draft-from-lng={draft?.type === "leg" ? draft.from.lng : ""}
      data-draft-to-lat={draft?.type === "leg" ? draft.to.lat : ""}
      data-draft-to-lng={draft?.type === "leg" ? draft.to.lng : ""}
      data-connecting-from={connectingFromStopId ?? ""}
    >
      <button
        type="button"
        data-testid="map-mock"
        data-stops={itinerary.stops.length}
        data-pick={pickMode ?? ""}
        data-selection={selection ? `${selection.type}:${selection.id}` : ""}
        onClick={() => onPick({ lat: 41.7, lng: 44.8 })}
      >map</button>
      {itinerary.stops.map((stop) => (
        <button
          key={stop.id}
          type="button"
          aria-label={`Select stop ${stop.name}`}
          onClick={() => pickMode === "connect" ? onConnectStop?.(stop.id) : onSelect({ type: "stop", id: stop.id })}
        />
      ))}
    </div>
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

const renderPage = (state?: { eventTitle: string }, userId = exampleItinerary.ownerUserId) => {
  const store = configureStore({
    reducer: { session: (current = { user: { id: userId } }) => current },
  });

  return render(
    <Provider store={store}>
      <ThemeProvider>
        <MemoryRouter initialEntries={[{ pathname: "/travel-calendar/event-1/planner", state }]}>
          <Routes><Route path="/travel-calendar/:eventId/planner" element={<TravelPlannerPage />} /></Routes>
        </MemoryRouter>
      </ThemeProvider>
    </Provider>,
  );
};

const findStopName = async (row: number, name: string) => {
  const stopRow = await screen.findByTestId(`stop-row-${row}`);
  return within(stopRow).findByText(name);
};

const selectSearchResult = async (query = "Tbilisi") => {
  geo.search.mockResolvedValue(exampleSearchResults);
  const input = screen.getByRole("combobox", { name: "Search place" });
  fireEvent.focus(input);
  fireEvent.change(input, { target: { value: query } });
  fireEvent.click(await screen.findByText("Tbilisi, Georgia"));
};

const isPaneDisplayed = () => {
  const pane = screen.getByTestId("planner-map-pane");
  expect(pane.hasAttribute("hidden")).toBe(false);
  return window.getComputedStyle(pane).display !== "none";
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

  test("render_WhenAcceptedParticipantOpensPlanner_ShowsDetailsWithoutMutationControls", async () => {
    renderPage(undefined, "participant-1");

    expect(await findStopName(4, "Hotel in Tbilisi")).toBeTruthy();
    expect(screen.getByTestId("map-mock")).toBeTruthy();
    expect(screen.queryByRole("combobox", { name: "Search place" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Add stop on map" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Add place on map" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Connect stops" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Remove stop Hotel in Tbilisi" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Select stop Hotel in Tbilisi" }));
    const stopForm = await screen.findByRole("form", { name: "Edit stop" });
    expect((within(stopForm).getByRole("textbox", { name: /^Name/ }) as HTMLInputElement).disabled).toBe(true);
    expect(within(stopForm).queryByRole("button", { name: "Save" })).toBeNull();
    fireEvent.click(within(stopForm).getByRole("button", { name: "Close" }));

    const timelineTravel = screen.getByRole("button", { name: (name) => name.startsWith(`Select travel to ${exampleItinerary.stops[2].name}`) });
    fireEvent.click(timelineTravel);
    fireEvent.click(timelineTravel);
    const legForm = await screen.findByRole("form", { name: "Edit leg" });
    expect((within(legForm).getByLabelText("Depart") as HTMLInputElement).disabled).toBe(true);
    expect(within(legForm).queryByRole("button", { name: "Save" })).toBeNull();
    expect(within(legForm).queryByRole("button", { name: "Delete" })).toBeNull();
    expect(within(legForm).queryByRole("button", { name: "Compute route" })).toBeNull();
    fireEvent.click(within(legForm).getByRole("button", { name: "Close" }));

    fireEvent.click(screen.getByText("Narikala Fortress"));
    const placeForm = await screen.findByRole("form", { name: "Edit place" });
    expect((within(placeForm).getByRole("textbox", { name: /^Name/ }) as HTMLInputElement).disabled).toBe(true);
    expect(within(placeForm).queryByRole("button", { name: "Save" })).toBeNull();
    expect(within(placeForm).queryByRole("button", { name: "Delete" })).toBeNull();
    expect(api.updateStop).not.toHaveBeenCalled();
    expect(api.updateLeg).not.toHaveBeenCalled();
    expect(api.updatePlace).not.toHaveBeenCalled();
    expect(api.removeStop).not.toHaveBeenCalled();
    expect(api.removeLeg).not.toHaveBeenCalled();
    expect(api.removePlace).not.toHaveBeenCalled();
    expect(api.computeLegRoute).not.toHaveBeenCalled();
  });

  test("render_WhenTimelineSelectionChanges_SharesSelectionWithStopListAndMap", async () => {
    const stop = exampleItinerary.stops[0];
    const leg = exampleItinerary.legs[0];
    api.get.mockResolvedValueOnce({
      ...exampleItinerary,
      timeline: [
        { kind: "Stay", start: "2026-12-10T04:00:00Z", end: "2026-12-10T04:30:00Z", stopId: stop.id },
        { kind: "Gap", start: "2026-12-10T04:30:00Z", end: "2026-12-10T05:00:00Z" },
        { kind: "Travel", start: "2026-12-10T05:00:00Z", end: "2026-12-10T05:35:00Z", legId: leg.id },
      ],
    });
    renderPage();

    const staySelection = await screen.findByRole("button", { name: (name) => name.startsWith(`Select stay at ${stop.name}`) });
    const gapSelection = screen.getByRole("button", { name: (name) => name.startsWith(`Select nearest stop: ${stop.name}`) });
    const travelSelection = screen.getByRole("button", { name: (name) => name.startsWith(`Select travel to ${exampleItinerary.stops[1].name}`) });
    const map = screen.getByTestId("map-mock");

    fireEvent.click(travelSelection);
    expect(map.getAttribute("data-selection")).toBe(`leg:${leg.id}`);
    fireEvent.click(gapSelection);
    expect(map.getAttribute("data-selection")).toBe(`stop:${stop.id}`);
    fireEvent.click(staySelection);
    expect(map.getAttribute("data-selection")).toBe(`stop:${stop.id}`);
    await findStopName(4, "Hotel in Tbilisi");
    fireEvent.click(screen.getByText("Hotel in Tbilisi"));
    expect(map.getAttribute("data-selection")).toBe(`stop:${exampleItinerary.stops[3].id}`);
  });

  test("gapToggle_WhenSwitchedOff_HidesUnplannedTimeAndKeepsOtherEntries", async () => {
    const stop = exampleItinerary.stops[0];
    const leg = exampleItinerary.legs[0];
    api.get.mockResolvedValueOnce({
      ...exampleItinerary,
      timeline: [
        { kind: "Stay", start: "2026-12-10T04:00:00Z", end: "2026-12-10T04:30:00Z", stopId: stop.id },
        { kind: "Gap", start: "2026-12-10T04:30:00Z", end: "2026-12-10T05:00:00Z" },
        { kind: "Travel", start: "2026-12-10T05:00:00Z", end: "2026-12-10T05:35:00Z", legId: leg.id },
      ],
    });
    renderPage();

    const gapToggle = await screen.findByRole("switch", { name: "Unplanned time" });
    const isGapEntry = (name: string) => name.startsWith(`Select nearest stop: ${stop.name}`);
    expect(screen.getByRole("button", { name: isGapEntry })).toBeTruthy();

    fireEvent.click(gapToggle);
    expect(screen.queryByRole("button", { name: isGapEntry })).toBeNull();
    expect(screen.getByRole("button", { name: (name) => name.startsWith(`Select stay at ${stop.name}`) })).toBeTruthy();

    fireEvent.click(gapToggle);
    expect(screen.getByRole("button", { name: isGapEntry })).toBeTruthy();
  });

  test("gapToggle_WhenSwitchedOff_RemembersTheChoiceForTheNextVisit", async () => {
    const view = renderPage();
    fireEvent.click(await screen.findByRole("switch", { name: "Unplanned time" }));
    expect(window.localStorage.getItem(GAP_VISIBILITY_STORAGE_KEY)).toBe("false");
    view.unmount();

    renderPage();
    expect((await screen.findByRole("switch", { name: "Unplanned time" }) as HTMLInputElement).checked).toBe(false);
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

  test("search_WhenResultSelected_CreatesUnsavedStopDraftWithConnectEnabled", async () => {
    renderPage();
    await findStopName(4, "Hotel in Tbilisi");
    await selectSearchResult();

    expect((screen.getByRole("textbox", { name: /^Name/ }) as HTMLInputElement).value).toBe("Tbilisi");
    expect((screen.getByRole("checkbox", { name: "Connect to previous stop" }) as HTMLInputElement).checked).toBe(true);
    expect(screen.getByTestId("planner-map-state").getAttribute("data-draft-type")).toBe("stop");
    expect(api.addStop).not.toHaveBeenCalled();
    expect(api.addLeg).not.toHaveBeenCalled();
    expect(api.addPlace).not.toHaveBeenCalled();
  });

  test("search_WhenPlaceModeSelected_CreatesUnsavedPlaceDraft", async () => {
    renderPage();
    await findStopName(4, "Hotel in Tbilisi");
    fireEvent.click(screen.getByRole("button", { name: "Add place on map" }));
    await selectSearchResult();

    expect((screen.getByRole("textbox", { name: /^Name/ }) as HTMLInputElement).value).toBe("Tbilisi");
    expect(screen.getByLabelText("Category")).toBeTruthy();
    expect(screen.getByTestId("planner-map-state").getAttribute("data-draft-type")).toBe("place");
    expect(api.addPlace).not.toHaveBeenCalled();
    expect(api.addStop).not.toHaveBeenCalled();
  });

  test("pickOnMap_WhenPlaceModeSelected_CreatesUnsavedPlaceDraft", async () => {
    geo.reverse.mockResolvedValue(exampleSearchResults[1]);
    renderPage();
    await findStopName(4, "Hotel in Tbilisi");

    fireEvent.click(screen.getByRole("button", { name: "Add place on map" }));
    fireEvent.click(screen.getByTestId("map-mock"));

    expect(await screen.findByLabelText("Category")).toBeTruthy();
    expect((screen.getByRole("textbox", { name: /^Name/ }) as HTMLInputElement).value).toBe("Warsaw");
    expect(screen.getByTestId("planner-map-state").getAttribute("data-draft-type")).toBe("place");
    expect(api.addPlace).not.toHaveBeenCalled();
  });

  test("savePlaceDraft_WhenSaved_AddsPlaceOnce", async () => {
    api.addPlace.mockResolvedValueOnce({ ...exampleItinerary, version: 2, places: [...exampleItinerary.places, { id: "new-place", name: "Warsaw", location: exampleSearchResults[1].location, isMustVisit: false, isVisited: false }] });
    geo.reverse.mockResolvedValue(exampleSearchResults[1]);
    renderPage();
    await findStopName(4, "Hotel in Tbilisi");

    fireEvent.click(screen.getByRole("button", { name: "Add place on map" }));
    fireEvent.click(screen.getByTestId("map-mock"));
    await screen.findByLabelText("Category");
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));

    await waitFor(() => expect(api.addPlace).toHaveBeenCalledTimes(1));
    expect(api.addPlace.mock.calls[0][2]).toEqual(expect.objectContaining({ name: "Warsaw", location: { lat: 41.7, lng: 44.8 } }));
    expect(api.addStop).not.toHaveBeenCalled();
  });

  test("draft_WhenDiscardedAfterMapPick_WritesNothing", async () => {
    geo.reverse.mockResolvedValue(exampleSearchResults[0]);
    renderPage();
    await findStopName(4, "Hotel in Tbilisi");

    fireEvent.click(screen.getByRole("button", { name: "Add stop on map" }));
    fireEvent.click(screen.getByTestId("map-mock"));
    await screen.findByRole("textbox", { name: /^Name/ });
    fireEvent.click(screen.getByRole("button", { name: "Discard" }));

    expect(screen.queryByRole("textbox", { name: /^Name/ })).toBeNull();
    expect(api.addStop).not.toHaveBeenCalled();
    expect(api.addLeg).not.toHaveBeenCalled();
    expect(api.addPlace).not.toHaveBeenCalled();
  });

  test("draft_WhenDiscardedBeforeReverseLookupCompletes_IgnoresLateResult", async () => {
    let resolveReverse: (result: typeof exampleSearchResults[number]) => void = () => undefined;
    geo.reverse.mockReturnValueOnce(new Promise((resolve) => { resolveReverse = resolve; }));
    renderPage();
    await findStopName(4, "Hotel in Tbilisi");

    fireEvent.click(screen.getByRole("button", { name: "Add stop on map" }));
    fireEvent.click(screen.getByTestId("map-mock"));
    await screen.findByRole("textbox", { name: /^Name/ });
    fireEvent.click(screen.getByRole("button", { name: "Discard" }));
    resolveReverse(exampleSearchResults[0]);

    await waitFor(() => expect(screen.queryByRole("textbox", { name: /^Name/ })).toBeNull());
    expect(api.addStop).not.toHaveBeenCalled();
  });

  test("pickOnMap_WhenReverseLookupFails_KeepsClickedCoordinatesInStopDraft", async () => {
    geo.reverse.mockRejectedValue(new Error("reverse lookup failed"));
    renderPage();
    await findStopName(4, "Hotel in Tbilisi");

    fireEvent.click(screen.getByRole("button", { name: "Add stop on map" }));
    fireEvent.click(screen.getByTestId("map-mock"));

    expect((await screen.findByRole("textbox", { name: /^Name/ }) as HTMLInputElement).value).toBe("41.7000, 44.8000");
    expect(screen.getByTestId("planner-map-state").getAttribute("data-draft-lat")).toBe("41.7");
    expect(screen.getByTestId("planner-map-state").getAttribute("data-draft-lng")).toBe("44.8");
    expect(api.addStop).not.toHaveBeenCalled();
  });

  test("saveStopDraft_WhenLinkOptionIsUnchecked_AddsStopWithoutLeg", async () => {
    const newStop = { id: "new-stop", order: 4, name: "Tbilisi", kind: "City" as const, location: { lat: 41.6938, lng: 44.8015 } };
    api.addStop.mockResolvedValueOnce({ ...exampleItinerary, version: 2, stops: [...exampleItinerary.stops, newStop] });
    renderPage();
    await findStopName(4, "Hotel in Tbilisi");
    await selectSearchResult();

    fireEvent.click(screen.getByRole("checkbox", { name: "Connect to previous stop" }));
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));

    await waitFor(() => expect(api.addStop).toHaveBeenCalledTimes(1));
    expect(api.addLeg).not.toHaveBeenCalled();
    expect(api.addStop.mock.calls[0][2]).toEqual(expect.objectContaining({ name: "Tbilisi", location: exampleSearchResults[0].location }));
  });

  test("saveStopDraft_WhenConnectOptionStaysChecked_AddsLegToPreviousStop", async () => {
    const newStop = { id: "new-stop", order: 4, name: "Tbilisi", kind: "City" as const, location: exampleSearchResults[0].location };
    const withStop = { ...exampleItinerary, version: 2, stops: [...exampleItinerary.stops, newStop] };
    api.addStop.mockResolvedValueOnce(withStop);
    api.addLeg.mockResolvedValueOnce({ ...withStop, version: 3, legs: [...exampleItinerary.legs, { id: "new-leg", fromStopId: exampleItinerary.stops[3].id, toStopId: newStop.id, mode: "Transfer" as const, status: "Idea" as const, routeSource: "Manual" as const }] });
    renderPage();
    await findStopName(4, "Hotel in Tbilisi");
    await selectSearchResult();

    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));

    await waitFor(() => expect(api.addLeg).toHaveBeenCalledTimes(1));
    expect(api.addLeg.mock.calls[0][2]).toEqual(expect.objectContaining({ fromStopId: exampleItinerary.stops[3].id, toStopId: newStop.id, mode: "Transfer" }));
  });

  test("saveDraft_WhenStopSaveFails_KeepsDraftAndShowsError", async () => {
    api.addStop.mockRejectedValueOnce(new ItineraryApiError({ status: 500, detail: "save failed" }));
    geo.reverse.mockResolvedValue(exampleSearchResults[0]);
    renderPage();
    await findStopName(4, "Hotel in Tbilisi");

    fireEvent.click(screen.getByRole("button", { name: "Add stop on map" }));
    fireEvent.click(screen.getByTestId("map-mock"));
    await screen.findByRole("textbox", { name: /^Name/ });
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));

    expect(await screen.findByText("The change was not saved")).toBeTruthy();
    expect((screen.getByRole("textbox", { name: /^Name/ }) as HTMLInputElement).value).toBe("Tbilisi");
    expect(screen.getByTestId("planner-map-state").getAttribute("data-draft-type")).toBe("stop");
  });

  test("connect_WhenTwoDifferentStopsSelected_CreatesUnsavedEditableLegDraft", async () => {
    renderPage();
    await findStopName(4, "Hotel in Tbilisi");

    fireEvent.click(screen.getByRole("button", { name: "Connect stops" }));
    fireEvent.click(screen.getByRole("button", { name: `Select stop ${exampleItinerary.stops[1].name}` }));
    expect(screen.getByTestId("planner-map-state").getAttribute("data-connecting-from")).toBe(exampleItinerary.stops[1].id);
    fireEvent.click(screen.getByRole("button", { name: `Select stop ${exampleItinerary.stops[2].name}` }));

    const form = await screen.findByRole("form", { name: "New leg" });
    expect(within(form).getByRole("combobox", { name: "From stop" })).toBeTruthy();
    expect(within(form).getByRole("combobox", { name: "To stop" })).toBeTruthy();
    expect(within(form).getByRole("button", { name: "Train" })).toBeTruthy();
    expect(within(form).getByLabelText("Depart")).toBeTruthy();
    expect(within(form).getByLabelText("Arrive")).toBeTruthy();
    fireEvent.mouseDown(within(form).getByRole("combobox", { name: "From stop" }));
    fireEvent.click(await screen.findByRole("option", { name: exampleItinerary.stops[0].name }));
    expect(within(form).getByText(`${exampleItinerary.stops[0].name} → ${exampleItinerary.stops[2].name}`)).toBeTruthy();
    fireEvent.change(within(form).getByLabelText("Depart"), { target: { value: "2026-12-10T08:00" } });
    expect((within(form).getByLabelText("Depart") as HTMLInputElement).value).toBe("2026-12-10T08:00");
    expect(api.addLeg).not.toHaveBeenCalled();
  });

  test("connect_WhenLegDraftEndpointChanges_UpdatesMapPreviewBeforeSave", async () => {
    renderPage();
    await findStopName(4, "Hotel in Tbilisi");

    fireEvent.click(screen.getByRole("button", { name: "Connect stops" }));
    fireEvent.click(screen.getByRole("button", { name: `Select stop ${exampleItinerary.stops[1].name}` }));
    fireEvent.click(screen.getByRole("button", { name: `Select stop ${exampleItinerary.stops[2].name}` }));

    const form = await screen.findByRole("form", { name: "New leg" });
    const map = screen.getByTestId("planner-map-state");
    expect(map.getAttribute("data-draft-from-lat")).toBe(String(exampleItinerary.stops[1].location.lat));

    fireEvent.mouseDown(within(form).getByRole("combobox", { name: "From stop" }));
    fireEvent.click(await screen.findByRole("option", { name: exampleItinerary.stops[0].name }));

    expect(map.getAttribute("data-draft-from-lat")).toBe(String(exampleItinerary.stops[0].location.lat));
    expect(map.getAttribute("data-draft-from-lng")).toBe(String(exampleItinerary.stops[0].location.lng));
    expect(api.addLeg).not.toHaveBeenCalled();
  });

  test("draft_WhenSaveIsPending_DisablesFieldsUntilSuccessfulSave", async () => {
    const newStop = { id: "new-stop", order: 4, name: "Tbilisi", kind: "City" as const, location: exampleSearchResults[0].location };
    const savedItinerary = { ...exampleItinerary, version: 2, stops: [...exampleItinerary.stops, newStop] };
    let resolveSave: (itinerary: TravelItinerary) => void = () => undefined;
    api.addStop.mockReturnValueOnce(new Promise<TravelItinerary>((resolve) => { resolveSave = resolve; }));
    renderPage();
    await findStopName(4, "Hotel in Tbilisi");
    await selectSearchResult();
    fireEvent.click(screen.getByRole("checkbox", { name: "Connect to previous stop" }));
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));

    const form = screen.getByRole("form", { name: "New stop" });
    await waitFor(() => expect((within(form).getByRole("button", { name: "Save draft" }) as HTMLButtonElement).disabled).toBe(true));
    const visibleFields = Array.from(form.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input, textarea"))
      .filter((field) => field.getAttribute("aria-hidden") !== "true");
    expect(visibleFields.every((field) => field.disabled)).toBe(true);
    expect((within(form).getByRole("button", { name: "Discard" }) as HTMLButtonElement).disabled).toBe(true);

    await act(async () => { resolveSave(savedItinerary); });

    expect(await screen.findByRole("form", { name: "Edit stop" })).toBeTruthy();
    expect(api.addStop).toHaveBeenCalledTimes(1);
    expect(api.addStop.mock.calls[0][2]).toEqual(expect.objectContaining({ name: "Tbilisi" }));
  });

  test("saveStop_WhenLinkFails_PreservesStopAndAllowsSeparateConnectRetry", async () => {
    const newStop = { id: "new-stop", order: 4, name: "Tbilisi", kind: "City" as const, location: exampleSearchResults[0].location };
    const withStop = { ...exampleItinerary, version: 2, stops: [...exampleItinerary.stops, newStop] };
    const retryLeg = { ...exampleItinerary.legs[0], id: "retry-leg", fromStopId: exampleItinerary.stops[3].id, toStopId: newStop.id };
    const withLink = { ...withStop, version: 3, legs: [...withStop.legs, retryLeg] };
    api.addStop.mockResolvedValueOnce(withStop);
    api.addLeg
      .mockRejectedValueOnce(new ItineraryApiError({ status: 500, detail: "link failed" }))
      .mockResolvedValueOnce(withLink);
    renderPage();
    await findStopName(4, "Hotel in Tbilisi");
    await selectSearchResult();
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));

    expect(await screen.findByText("Stop saved, but its link failed. Select Connect stops to retry.")).toBeTruthy();
    expect(await findStopName(5, "Tbilisi")).toBeTruthy();
    expect(screen.queryByRole("form", { name: "New stop" })).toBeNull();
    expect(screen.getByRole("form", { name: "Edit stop" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Connect stops" }));
    fireEvent.click(screen.getByRole("button", { name: `Select stop ${exampleItinerary.stops[3].name}` }));
    fireEvent.click(screen.getByRole("button", { name: `Select stop ${newStop.name}` }));
    fireEvent.click(await within(await screen.findByRole("form", { name: "New leg" })).findByRole("button", { name: "Save draft" }));

    expect(await screen.findByRole("form", { name: "Edit leg" })).toBeTruthy();
    expect(api.addStop).toHaveBeenCalledTimes(1);
    expect(api.addLeg).toHaveBeenCalledTimes(2);
    expect(api.addLeg.mock.calls[1][2]).toEqual(expect.objectContaining({ fromStopId: exampleItinerary.stops[3].id, toStopId: newStop.id }));
  });

  test("connect_WhenSameStopSelectedTwice_DoesNotCreateLegDraft", async () => {
    renderPage();
    await findStopName(4, "Hotel in Tbilisi");

    fireEvent.click(screen.getByRole("button", { name: "Connect stops" }));
    const stop = screen.getByRole("button", { name: `Select stop ${exampleItinerary.stops[1].name}` });
    fireEvent.click(stop);
    fireEvent.click(stop);

    expect(screen.queryByRole("form", { name: "New leg" })).toBeNull();
    expect(api.addLeg).not.toHaveBeenCalled();
  });

  test("connect_WhenDraftIsDiscarded_WritesNothing", async () => {
    renderPage();
    await findStopName(4, "Hotel in Tbilisi");

    fireEvent.click(screen.getByRole("button", { name: "Connect stops" }));
    fireEvent.click(screen.getByRole("button", { name: `Select stop ${exampleItinerary.stops[1].name}` }));
    fireEvent.click(screen.getByRole("button", { name: `Select stop ${exampleItinerary.stops[2].name}` }));
    const form = await screen.findByRole("form", { name: "New leg" });
    fireEvent.click(within(form).getByRole("button", { name: "Discard" }));

    expect(screen.queryByRole("form", { name: "New leg" })).toBeNull();
    expect(api.addLeg).not.toHaveBeenCalled();
  });

  test("saveLegDraft_WhenSaved_OpensSavedLegInspectorAfterOneAdd", async () => {
    const newLeg = { id: "new-leg", fromStopId: exampleItinerary.stops[1].id, toStopId: exampleItinerary.stops[2].id, mode: "Train" as const, status: "Idea" as const, routeSource: "Manual" as const };
    api.addLeg.mockResolvedValueOnce({ ...exampleItinerary, version: 2, legs: [...exampleItinerary.legs, newLeg] });
    renderPage();
    await findStopName(4, "Hotel in Tbilisi");

    fireEvent.click(screen.getByRole("button", { name: "Connect stops" }));
    fireEvent.click(screen.getByRole("button", { name: `Select stop ${exampleItinerary.stops[1].name}` }));
    fireEvent.click(screen.getByRole("button", { name: `Select stop ${exampleItinerary.stops[2].name}` }));
    const form = await screen.findByRole("form", { name: "New leg" });
    fireEvent.click(within(form).getByRole("button", { name: "Train" }));
    fireEvent.click(within(form).getByRole("button", { name: "Save draft" }));

    await waitFor(() => expect(api.addLeg).toHaveBeenCalledTimes(1));
    expect(api.addLeg.mock.calls[0][2]).toEqual(expect.objectContaining({ fromStopId: exampleItinerary.stops[1].id, toStopId: exampleItinerary.stops[2].id, mode: "Train", status: "Idea" }));
    expect(await screen.findByLabelText("Edit leg")).toBeTruthy();
    expect(screen.queryByRole("form", { name: "New leg" })).toBeNull();
  });

  test("saveLegDraft_WhenSaveFails_KeepsLegDraftAndShowsError", async () => {
    api.addLeg.mockRejectedValueOnce(new ItineraryApiError({ status: 500, detail: "save failed" }));
    renderPage();
    await findStopName(4, "Hotel in Tbilisi");

    fireEvent.click(screen.getByRole("button", { name: "Connect stops" }));
    fireEvent.click(screen.getByRole("button", { name: `Select stop ${exampleItinerary.stops[1].name}` }));
    fireEvent.click(screen.getByRole("button", { name: `Select stop ${exampleItinerary.stops[2].name}` }));
    const form = await screen.findByRole("form", { name: "New leg" });
    fireEvent.click(within(form).getByRole("button", { name: "Save draft" }));

    expect(await screen.findByText("The change was not saved")).toBeTruthy();
    expect(screen.getByRole("form", { name: "New leg" })).toBeTruthy();
    expect(api.addLeg).toHaveBeenCalledTimes(1);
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

  test("removeStop_WhenCascadeDeleteIsPending_DisablesTheAction", async () => {
    api.removeStop.mockRejectedValueOnce(new ItineraryApiError({ status: 409, code: "TRAVEL_ITINERARY_STOP_HAS_LEGS", detail: "legs" }));
    api.removeStop.mockReturnValueOnce(new Promise(() => undefined));
    renderPage();
    await findStopName(4, "Hotel in Tbilisi");

    fireEvent.click(screen.getByLabelText("Remove stop Hotel in Tbilisi"));
    fireEvent.click(await screen.findByRole("button", { name: "Delete with legs" }));

    await waitFor(() => expect(screen.getByRole("button", { name: "Delete with legs" })).toHaveProperty("disabled", true));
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
    expect(isPaneDisplayed()).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "Hide map" }));

    expect(isPaneDisplayed()).toBe(false);
    expect(screen.getByRole("button", { name: "Show map" }).getAttribute("aria-pressed")).toBe("false");
    expect(screen.queryByLabelText("Add stop on map")).toBeNull();
    expect(window.localStorage.getItem(MAP_VISIBILITY_STORAGE_KEY)).toBe("false");

    unmount();
    renderPage();
    await findStopName(4, "Hotel in Tbilisi");
    expect(isPaneDisplayed()).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "Show map" }));

    expect(isPaneDisplayed()).toBe(true);
    expect(window.localStorage.getItem(MAP_VISIBILITY_STORAGE_KEY)).toBe("true");
  });

  test("mapToggle_WhenNothingStoredOnMobile_StartsShown", async () => {
    window.localStorage.clear();
    renderPage();
    await findStopName(4, "Hotel in Tbilisi");

    expect(isPaneDisplayed()).toBe(true);
    expect(screen.getByRole("button", { name: "Hide map" })).toBeTruthy();
  });

  test("mapToggle_WhenNothingStoredOnDesktop_StartsShown", async () => {
    window.localStorage.clear();
    stubDesktopViewport();
    renderPage();
    await findStopName(4, "Hotel in Tbilisi");

    expect(isPaneDisplayed()).toBe(true);
    expect(screen.getByRole("button", { name: "Hide map" })).toBeTruthy();
  });

  test.each([["shown", "true"], ["hidden", "false"]])("render_WhenDesktopWithMap%s_ShowsStopsAboveTotalsInOnePanelBesideTimeline", async (_label, stored) => {
    window.localStorage.setItem(MAP_VISIBILITY_STORAGE_KEY, stored);
    stubDesktopViewport();
    renderPage();

    const timelinePanel = await screen.findByTestId("planner-timeline-panel");
    const detailsPanel = screen.getByTestId("planner-details-panel");
    expect(await findStopName(4, "Hotel in Tbilisi")).toBeTruthy();
    expect(within(timelinePanel).getByTestId("travel-timeline")).toBeTruthy();
    expect(within(detailsPanel).queryByTestId("travel-timeline")).toBeNull();
    const stopsHeading = within(detailsPanel).getByRole("heading", { name: "Stops" });
    const totalsHeading = within(detailsPanel).getByRole("heading", { name: "Trip totals" });
    expect(stopsHeading.compareDocumentPosition(totalsHeading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(detailsPanel).getByTestId("timeline-totals")).toBeTruthy();
    expect(screen.queryByRole("tab")).toBeNull();
    expect(isPaneDisplayed()).toBe(stored === "true");
  });

  test("render_WhenMobile_StacksMapTimelineAndCombinedPanelInOrder", async () => {
    renderPage();
    await findStopName(4, "Hotel in Tbilisi");

    const order = [screen.getByTestId("planner-map-pane"), screen.getByTestId("planner-timeline-panel"), screen.getByTestId("planner-details-panel")];
    expect(order[0].compareDocumentPosition(order[1]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(order[1].compareDocumentPosition(order[2]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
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
    expect(drawer.className).toContain("MuiDrawer-anchorBottom");

    fireEvent.click(within(drawer).getByText("Close"));
    await waitFor(() => expect(screen.queryByLabelText("Edit stop")).toBeNull());
  });

  test("timelineSelect_WhenFirstClick_SelectsWithoutEditorAndSecondClickOpensEditor", async () => {
    renderPage();
    await findStopName(4, "Hotel in Tbilisi");
    const timelineStop = within(screen.getByTestId("planner-timeline-panel")).getAllByRole("button", { name: /^Select stay at Hotel in Tbilisi/ })[0];

    fireEvent.click(timelineStop);
    expect(screen.getByTestId("map-mock").getAttribute("data-selection")).toMatch(/^stop:/);
    expect(screen.queryByLabelText("Edit stop")).toBeNull();

    fireEvent.click(timelineStop);
    expect(within(screen.getByTestId("editor-drawer")).getByLabelText("Edit stop")).toBeTruthy();
  });

  test("timelineSelect_WhenMapClickedAfterTimelineSelect_OpensEditor", async () => {
    renderPage();
    await findStopName(4, "Hotel in Tbilisi");
    fireEvent.click(within(screen.getByTestId("planner-timeline-panel")).getAllByRole("button", { name: /^Select stay at Hotel in Tbilisi/ })[0]);
    expect(screen.getByTestId("map-mock").getAttribute("data-selection")).toMatch(/^stop:/);
    expect(screen.queryByLabelText("Edit stop")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Select stop Hotel in Tbilisi" }));
    expect(within(screen.getByTestId("editor-drawer")).getByLabelText("Edit stop")).toBeTruthy();
  });

  test("editStop_WhenDesktopStopSelected_AnchorsInspectorOnRight", async () => {
    stubDesktopViewport();
    renderPage();
    await findStopName(4, "Hotel in Tbilisi");
    fireEvent.click(await findStopName(4, "Hotel in Tbilisi"));

    const drawer = screen.getByTestId("editor-drawer");
    expect(within(drawer).getByLabelText("Edit stop")).toBeTruthy();
    expect(drawer.className).toContain("MuiDrawer-anchorRight");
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
