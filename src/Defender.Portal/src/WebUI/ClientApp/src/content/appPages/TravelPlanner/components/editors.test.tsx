import { act, fireEvent, render, screen, within } from "@testing-library/react";

import "src/localization/i18n";
import ThemeProvider from "src/theme/ThemeProvider";
import { TRANSPORT_MODES } from "src/api/travelItinerary";
import { exampleItinerary, exampleSearchResults } from "../mocks/exampleItinerary";
import { GEO_SEARCH_DEBOUNCE_MS, GeoSearchBox } from "./GeoSearchBox";
import { LegEditor } from "./LegEditor";
import { MapAttribution } from "./MapAttribution";
import { StopList, reorderIds } from "./StopList";
import { WarningIndicator } from "./WarningIndicator";

const renderThemed = (node: React.ReactNode) => render(<ThemeProvider>{node}</ThemeProvider>);
const [home, airport, kutaisi, hotel] = exampleItinerary.stops;
const [taxiLeg, flightLeg] = exampleItinerary.legs;

describe("MapAttribution", () => {
  test("render_WhenShown_ContainsAllRequiredAttributionsWithLinks", () => {
    renderThemed(<MapAttribution />);

    expect(screen.getByText("OpenFreeMap")).toBeTruthy();
    expect(screen.getByText("© OpenMapTiles")).toBeTruthy();
    expect(screen.getByText("Data from OpenStreetMap")).toBeTruthy();
    expect(screen.getByText("Routing by FOSSGIS").getAttribute("href")).toBe("https://routing.openstreetmap.de/");
    expect(screen.getByText("Transit data: Transitous sources").getAttribute("href")).toBe("https://transitous.org/sources/");
  });
});

describe("GeoSearchBox", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  test("typing_WhenQueryChangesQuickly_SearchesOnceAfterDebounceAndSelectsResult", async () => {
    const search = vi.fn().mockResolvedValue(exampleSearchResults);
    const onSelect = vi.fn();
    renderThemed(<GeoSearchBox search={search} onSelect={onSelect} />);
    const input = screen.getByRole("combobox");
    fireEvent.focus(input);

    fireEvent.change(input, { target: { value: "Tb" } });
    fireEvent.change(input, { target: { value: "Tbil" } });
    expect(search).not.toHaveBeenCalled();
    await act(async () => { vi.advanceTimersByTime(GEO_SEARCH_DEBOUNCE_MS); });

    expect(search).toHaveBeenCalledTimes(1);
    expect(search.mock.calls[0][0]).toBe("Tbil");
    await act(async () => {});
    fireEvent.click(screen.getByText("Tbilisi, Georgia"));
    expect(onSelect).toHaveBeenCalledWith(exampleSearchResults[0]);
  });

  test("typing_WhenQueryIsTooShort_DoesNotSearch", async () => {
    const search = vi.fn().mockResolvedValue([]);
    renderThemed(<GeoSearchBox search={search} onSelect={vi.fn()} />);

    const input = screen.getByRole("combobox");
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "T" } });
    await act(async () => { vi.advanceTimersByTime(GEO_SEARCH_DEBOUNCE_MS * 2); });

    expect(search).not.toHaveBeenCalled();
  });
});

describe("StopList", () => {
  const baseProps = {
    stops: exampleItinerary.stops,
    legs: exampleItinerary.legs,
    warnings: [{ code: "MissingLeg" as const, severity: "Warning" as const, messageKey: "k", stopIds: [airport.id], legIds: [] }],
    selection: null,
    onSelect: vi.fn(),
    onReorder: vi.fn(),
    onRemoveStop: vi.fn(),
  };

  test("reorderIds_WhenDraggedOntoLaterId_MovesItToThatPosition", () => {
    expect(reorderIds(["a", "b", "c", "d"], "a", "c")).toEqual(["b", "c", "a", "d"]);
    expect(reorderIds(["a", "b"], "a", "a")).toEqual(["a", "b"]);
  });

  test("drop_WhenFirstStopDraggedOntoThird_ReportsFullReorderedIdList", () => {
    const onReorder = vi.fn();
    renderThemed(<StopList {...baseProps} onReorder={onReorder} />);

    fireEvent.dragStart(screen.getByTestId("stop-row-1"));
    fireEvent.drop(screen.getByTestId("stop-row-3"));

    expect(onReorder).toHaveBeenCalledWith([airport.id, kutaisi.id, home.id, hotel.id]);
  });

  test("render_WhenStopHasWarning_ShowsWarningIconInsideThatStopRow", () => {
    renderThemed(<StopList {...baseProps} />);

    expect(screen.getAllByRole("img", { name: "No leg to the next stop" }).length).toBeGreaterThan(0);
    expect(screen.queryByText("No leg to the next stop")).toBeNull();
  });

  test("click_WhenLegChipAndRemoveButton_ReportSelectionAndRemoval", () => {
    const onSelect = vi.fn();
    const onRemoveStop = vi.fn();
    renderThemed(<StopList {...baseProps} onSelect={onSelect} onRemoveStop={onRemoveStop} />);

    fireEvent.click(screen.getByText("Flight"));
    fireEvent.click(screen.getByLabelText("Remove stop Hotel in Tbilisi"));

    expect(onSelect).toHaveBeenCalledWith({ type: "leg", id: flightLeg.id });
    expect(onRemoveStop).toHaveBeenCalledWith(hotel.id);
  });

  test("render_WhenOwnerIsBusy_KeepsRemoveControlVisibleAndDisabled", () => {
    renderThemed(<StopList {...baseProps} disabled />);

    const removeButton = screen.getByLabelText("Remove stop Hotel in Tbilisi");
    expect(removeButton).toBeTruthy();
    expect((removeButton as HTMLButtonElement).disabled).toBe(true);
  });
});

describe("WarningIndicator", () => {
  test("render_WhenWarningsGiven_ShowsIconLabelledWithLocalizedMessages", () => {
    renderThemed(<WarningIndicator warnings={[
      { code: "TransferBufferTooShort", severity: "Warning", messageKey: "k", stopIds: [], legIds: [] },
      { code: "MissingTimeZone", severity: "Warning", messageKey: "k", stopIds: [], legIds: [] },
    ]} />);

    const indicator = screen.getByRole("img", { name: "Transfer buffer is too short; Stop has no time zone" });
    expect(indicator.getAttribute("data-severity")).toBe("Warning");
    expect(screen.queryByText("Transfer buffer is too short")).toBeNull();
  });

  test("hover_WhenWarningsGiven_ShowsReasonsInTooltip", async () => {
    renderThemed(<WarningIndicator warnings={[{ code: "TransferBufferTooShort", severity: "Warning", messageKey: "k", stopIds: [], legIds: [] }]} />);

    fireEvent.mouseOver(screen.getByTestId("warning-indicator"));

    expect(await screen.findByText("Transfer buffer is too short")).toBeTruthy();
  });

  test("render_WhenSeveritiesMixed_UsesHighestSeverity", () => {
    renderThemed(<WarningIndicator warnings={[
      { code: "MissingTimeZone", severity: "Warning", messageKey: "k", stopIds: [], legIds: [] },
      { code: "LegOverlap", severity: "Error", messageKey: "k", stopIds: [], legIds: [] },
    ]} />);

    expect(screen.getByTestId("warning-indicator").getAttribute("data-severity")).toBe("Error");
  });
});

describe("LegEditor", () => {
  const props = {
    mode: "edit" as const,
    leg: flightLeg,
    fromStop: airport,
    toStop: kutaisi,
    warnings: [],
    onSave: vi.fn(),
    onRemove: vi.fn(),
    onComputeRoute: vi.fn(),
    onClose: vi.fn(),
  };

  test("render_WhenOpened_OffersAllThirteenTransportModesAndShowsZones", () => {
    renderThemed(<LegEditor {...props} />);

    for (const mode of TRANSPORT_MODES) expect(screen.getByTestId(`mode-icon-${mode}`)).toBeTruthy();
    expect(TRANSPORT_MODES).toHaveLength(13);
    expect(screen.getByText(/Europe\/Warsaw/)).toBeTruthy();
    expect(screen.getByText(/Asia\/Tbilisi/)).toBeTruthy();
  });

  test("submit_WhenModeAndCostChanged_SavesLegWithUpperCaseCurrencyAndNewMode", () => {
    const onSave = vi.fn();
    renderThemed(<LegEditor {...props} leg={taxiLeg} fromStop={home} toStop={airport} onSave={onSave} />);

    fireEvent.click(screen.getByLabelText("Train"));
    fireEvent.change(screen.getByLabelText("Currency"), { target: { value: "eur" } });
    fireEvent.change(screen.getByLabelText("Cost"), { target: { value: "42.5" } });
    fireEvent.click(screen.getByText("Save"));

    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ id: taxiLeg.id, mode: "Train", costAmount: 42.5, currencyCode: "EUR" }));
  });

  test("click_WhenDeleteAndComputeRoute_InvokeCallbacks", () => {
    const onRemove = vi.fn();
    const onComputeRoute = vi.fn();
    renderThemed(<LegEditor {...props} onRemove={onRemove} onComputeRoute={onComputeRoute} />);

    fireEvent.click(screen.getByText("Delete"));
    fireEvent.click(screen.getByText("Compute route"));

    expect(onRemove).toHaveBeenCalledTimes(1);
    expect(onComputeRoute).toHaveBeenCalledTimes(1);
  });

  test("submit_WhenCreateDraftEndpointsModeAndTimesChange_SavesUpdatedLegInput", async () => {
    const onSave = vi.fn();
    const createProps = {
      ...props,
      mode: "create",
      draft: { fromStopId: airport.id, toStopId: kutaisi.id, mode: "Flight", status: "Idea" },
      stops: exampleItinerary.stops,
      onDraftChange: vi.fn(),
    } as unknown as React.ComponentProps<typeof LegEditor>;
    renderThemed(<LegEditor {...createProps} onSave={onSave} />);
    const form = screen.getByRole("form", { name: "New leg" });

    fireEvent.mouseDown(screen.getByRole("combobox", { name: "From stop" }));
    fireEvent.click(await screen.findByRole("option", { name: home.name }));
    fireEvent.change(screen.getByLabelText("Depart"), { target: { value: "2026-12-10T08:00" } });
    fireEvent.change(screen.getByLabelText("Arrive"), { target: { value: "2026-12-10T09:00" } });
    fireEvent.click(within(form).getByRole("button", { name: "Train" }));
    fireEvent.click(within(form).getByRole("button", { name: "Save draft" }));

    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
      fromStopId: home.id,
      toStopId: kutaisi.id,
      mode: "Train",
      status: "Idea",
      departAt: expect.any(String),
      arriveAt: expect.any(String),
    }));
  });
});
