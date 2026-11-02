import { render, waitFor } from "@testing-library/react";
import type { PlannerSelection } from "../selection";
import "src/localization/i18n";
import ThemeProvider from "src/theme/ThemeProvider";
import { exampleItinerary } from "../mocks/exampleItinerary";
import { PlannerMap } from "./PlannerMap";

const mapLayers = vi.hoisted(() => [] as Array<Record<string, unknown>>);
const mapCamera = vi.hoisted(() => ({ fitBounds: vi.fn(), flyTo: vi.fn(), resize: vi.fn() }));

vi.mock("@vis.gl/react-maplibre", async () => {
  const React = await import("react");
  return {
    Map: React.forwardRef<unknown, Record<string, unknown>>((props, ref) => {
      React.useImperativeHandle(ref, () => mapCamera);
      return React.createElement("div", { "data-testid": "mock-map" }, props.children as React.ReactNode);
    }),
    Layer: (props: Record<string, unknown>) => { mapLayers.push(props); return null; },
    Marker: () => null,
    NavigationControl: () => null,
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
  onPick: vi.fn(),
  onSelect: vi.fn(),
});

const renderPlannerMap = (selection: PlannerSelection | null, visible = true) => render(
  <ThemeProvider>
    <PlannerMap {...propsFor(selection)} visible={visible} />
  </ThemeProvider>,
);

describe("PlannerMap", () => {
  beforeEach(() => { vi.clearAllMocks(); mapLayers.length = 0; });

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
});
