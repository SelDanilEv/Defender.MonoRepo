import { render } from "@testing-library/react";
import type { PlannerSelection } from "../selection";
import "src/localization/i18n";
import ThemeProvider from "src/theme/ThemeProvider";
import { exampleItinerary } from "../mocks/exampleItinerary";
import { PlannerMap } from "./PlannerMap";

const mapCamera = vi.hoisted(() => ({ fitBounds: vi.fn(), flyTo: vi.fn() }));

vi.mock("@vis.gl/react-maplibre", async () => {
  const React = await import("react");
  return {
    Map: React.forwardRef<unknown, Record<string, unknown>>((_props, ref) => {
      React.useImperativeHandle(ref, () => mapCamera);
      return React.createElement("div", { "data-testid": "mock-map" });
    }),
    Layer: () => null,
    Marker: () => null,
    NavigationControl: () => null,
    Source: () => null,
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

const renderPlannerMap = (selection: PlannerSelection | null) => render(
  <ThemeProvider>
    <PlannerMap {...propsFor(selection)} />
  </ThemeProvider>,
);

describe("PlannerMap", () => {
  beforeEach(() => vi.clearAllMocks());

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
});
