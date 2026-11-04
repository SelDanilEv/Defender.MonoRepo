import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { PlannerSelection } from "../selection";
import "src/localization/i18n";
import ThemeProvider from "src/theme/ThemeProvider";
import { exampleItinerary } from "../mocks/exampleItinerary";
import { PlannerMap } from "./PlannerMap";

const mapLayers = vi.hoisted(() => [] as Array<Record<string, unknown>>);
const geolocateControls = vi.hoisted(() => [] as Array<Record<string, unknown>>);
const mapCamera = vi.hoisted(() => ({ fitBounds: vi.fn(), flyTo: vi.fn(), resize: vi.fn() }));

vi.mock("@vis.gl/react-maplibre", async () => {
  const React = await import("react");
  return {
    Map: React.forwardRef<unknown, Record<string, unknown>>((props, ref) => {
      React.useImperativeHandle(ref, () => mapCamera);
      return React.createElement("div", {
        "data-testid": "mock-map",
        onClick: () => (props.onClick as ((event: unknown) => void) | undefined)?.({ lngLat: { lat: 41.7, lng: 44.8 }, features: [] }),
      }, props.children as React.ReactNode);
    }),
    Layer: (props: Record<string, unknown>) => { mapLayers.push(props); return null; },
    Marker: ({ children }: { children?: React.ReactNode }) => React.createElement("div", { "data-testid": "mock-marker" }, children),
    NavigationControl: () => null,
    GeolocateControl: (props: Record<string, unknown>) => { geolocateControls.push(props); return null; },
    Source: ({ children }: { children?: React.ReactNode }) => children ?? null,
  };
});

vi.mock("../mapStyle", () => ({
  OPEN_FREE_MAP_STYLE_URL: "",
  configureMapWorker: vi.fn(),
}));

vi.mock("./MapAttribution", () => ({ MapAttribution: () => null }));

const propsFor = (selection: PlannerSelection | null) => ({
  itinerary: exampleItinerary,
  selection,
  pickMode: null,
  draft: null,
  connectingFromStopId: null,
  onPick: vi.fn(),
  onSelect: vi.fn(),
  onConnectStop: vi.fn(),
});

const renderPlannerMap = (selection: PlannerSelection | null, visible = true) => render(
  <ThemeProvider>
    <PlannerMap {...propsFor(selection)} visible={visible} />
  </ThemeProvider>,
);

describe("PlannerMap", () => {
  beforeEach(() => { vi.clearAllMocks(); mapLayers.length = 0; geolocateControls.length = 0; });

  test("PlannerMap_WhenStopSelectionChanges_FliesToSelectedStop", () => {
    const { rerender } = renderPlannerMap(null);

    rerender(
      <ThemeProvider>
        <PlannerMap {...propsFor({ type: "stop", id: exampleItinerary.stops[0].id })} />
      </ThemeProvider>,
    );

    expect(mapCamera.flyTo).toHaveBeenCalledWith({
      center: [21.0122, 52.2297],
      zoom: 12,
      duration: 800,
    });
    expect(mapCamera.fitBounds).not.toHaveBeenCalled();
  });

  test("PlannerMap_WhenLegSelectionChanges_FitsSelectedEndpoints", () => {
    const flight = exampleItinerary.legs[1];

    renderPlannerMap({ type: "leg", id: flight.id });

    expect(mapCamera.fitBounds).toHaveBeenCalledWith(
      [[20.9671, 42.1767], [42.4826, 52.1657]],
      { padding: 60, maxZoom: 12 },
    );
    expect(mapCamera.flyTo).not.toHaveBeenCalled();
  });

  test("PlannerMap_WhenItineraryRefreshesWithSameSelection_DoesNotMoveCamera", () => {
    const selection: PlannerSelection = { type: "stop", id: exampleItinerary.stops[0].id };
    const { rerender } = renderPlannerMap(selection);
    vi.clearAllMocks();

    rerender(
      <ThemeProvider>
        <PlannerMap
          {...propsFor(selection)}
          itinerary={{ ...exampleItinerary, stops: [...exampleItinerary.stops], legs: [...exampleItinerary.legs] }}
        />
      </ThemeProvider>,
    );

    expect(mapCamera.flyTo).not.toHaveBeenCalled();
    expect(mapCamera.fitBounds).not.toHaveBeenCalled();
  });

  test("PlannerMap_WhenBecomesVisible_ResizesTheMapSoTilesFillTheContainer", async () => {
    const { rerender } = renderPlannerMap(null, false);
    expect(mapCamera.resize).not.toHaveBeenCalled();

    rerender(
      <ThemeProvider>
        <PlannerMap {...propsFor(null)} visible />
      </ThemeProvider>,
    );

    await waitFor(() => expect(mapCamera.resize).toHaveBeenCalledTimes(1));
  });

  test("PlannerMap_WhenRendered_OffsetsOutboundAndReturnLinesByTravelDirection", () => {
    renderPlannerMap(null);

    const offsetOf = (id: string) => (mapLayers.find((layer) => layer.id === id)?.paint as Record<string, number>)["line-offset"];
    expect(offsetOf("legs-outbound")).toBe(4);
    expect(offsetOf("legs-return")).toBe(4);
    expect(offsetOf("legs-local")).toBe(0);
  });

  test("PlannerMap_WhenRendered_ShowsGeolocateControlThatTracksUserLocationOnDemand", () => {
    renderPlannerMap(null);

    expect(geolocateControls).toHaveLength(1);
    expect(geolocateControls[0]).toMatchObject({
      position: "top-right",
      trackUserLocation: true,
      showAccuracyCircle: true,
      positionOptions: { enableHighAccuracy: true },
    });
  });

  test("PlannerMap_WhenMapClickedInPickMode_ReportsClickedCoordinates", () => {
    const props = { ...propsFor(null), pickMode: "stop" as const };
    render(<ThemeProvider><PlannerMap {...props} /></ThemeProvider>);

    fireEvent.click(screen.getByTestId("mock-map"));

    expect(props.onPick).toHaveBeenCalledWith({ lat: 41.7, lng: 44.8 });
  });

  test("PlannerMap_WhenStopMarkerReceivesEnter_ReportsKeyboardSelection", () => {
    const props = propsFor(null);
    render(<ThemeProvider><PlannerMap {...props} /></ThemeProvider>);
    const stop = exampleItinerary.stops[0];
    const marker = screen.getByRole("button", { name: stop.name });

    fireEvent.keyDown(marker, { key: "Enter" });

    expect(props.onSelect).toHaveBeenCalledWith({ type: "stop", id: stop.id });
  });

  test("PlannerMap_WhenConnectMarkerReceivesSpace_ReportsEndpointSelection", () => {
    const props = propsFor(null);
    const onConnectStop = vi.fn();
    const connectProps = { ...props, pickMode: "connect", onConnectStop } as unknown as React.ComponentProps<typeof PlannerMap>;
    render(<ThemeProvider><PlannerMap {...connectProps} /></ThemeProvider>);
    const stop = exampleItinerary.stops[0];

    fireEvent.keyDown(screen.getByRole("button", { name: stop.name }), { key: " " });

    expect(onConnectStop).toHaveBeenCalledWith(stop.id);
    expect(props.onSelect).not.toHaveBeenCalled();
  });

  test("PlannerMap_WhenDraftChanges_ShowsPreviewMarker", () => {
    const props = propsFor(null);
    const draft = { type: "stop", name: "New stop", location: { lat: 41.7, lng: 44.8 } };
    const previewProps = { ...props, draft } as unknown as React.ComponentProps<typeof PlannerMap>;
    render(<ThemeProvider><PlannerMap {...previewProps} /></ThemeProvider>);

    expect(screen.getByRole("img", { name: "New stop" })).toBeTruthy();
  });

  test("PlannerMap_WhenLegDraftIsProvided_RendersDirectLinePreview", () => {
    const props = propsFor(null);
    const draft = {
      type: "leg",
      from: exampleItinerary.stops[1].location,
      to: exampleItinerary.stops[2].location,
    };
    const previewProps = { ...props, draft } as unknown as React.ComponentProps<typeof PlannerMap>;
    render(<ThemeProvider><PlannerMap {...previewProps} /></ThemeProvider>);

    expect(mapLayers.some((layer) => layer.id === "draft-leg-line")).toBe(true);
  });

  test("PlannerMap_WhenReducedMotionIsEnabled_FocusesSelectedStopWithoutAnimation", () => {
    const originalMatchMedia = window.matchMedia;
    window.matchMedia = ((query: string) => ({
      matches: query.includes("prefers-reduced-motion"),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
      onchange: null,
    })) as unknown as typeof window.matchMedia;

    renderPlannerMap({ type: "stop", id: exampleItinerary.stops[0].id });

    expect(mapCamera.flyTo).toHaveBeenCalledWith(expect.objectContaining({ duration: 0 }));
    window.matchMedia = originalMatchMedia;
  });
});
