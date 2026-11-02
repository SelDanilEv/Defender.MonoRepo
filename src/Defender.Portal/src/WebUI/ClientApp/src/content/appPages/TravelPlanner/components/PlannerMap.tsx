import { useEffect, useMemo, useRef } from "react";
import { Box, useTheme } from "@mui/material";
import PlaceIcon from "@mui/icons-material/Place";
import StarIcon from "@mui/icons-material/Star";
import { Layer, Map, Marker, NavigationControl, Source } from "@vis.gl/react-maplibre";
import type { MapLayerMouseEvent, MapRef } from "@vis.gl/react-maplibre";
import type { TravelItinerary } from "src/api/travelItinerary";
import { boundsOf } from "../geometry";
import { buildLegFeatures } from "../legFeatures";
import { OPEN_FREE_MAP_STYLE_URL, configureMapWorker } from "../mapStyle";
import { LEG_LINE_OFFSETS, getLegDirectionStyle } from "../legDirectionStyle";
import type { PickMode, PlannerSelection } from "../selection";
import { MapAttribution } from "./MapAttribution";

const LEG_LAYER_IDS = ["legs-outbound", "legs-return", "legs-local"];
const FIT_OPTIONS = { padding: 60, maxZoom: 12 };
const LINE_LAYOUT = { "line-cap": "butt", "line-join": "round" } as const;
const DEFAULT_VIEW = { longitude: 21.0122, latitude: 52.2297, zoom: 4 };

configureMapWorker();

export interface PlannerMapProps {
  itinerary: TravelItinerary;
  selection: PlannerSelection | null;
  pickMode: PickMode;
  visible?: boolean;
  onPick: (point: { lat: number; lng: number }) => void;
  onSelect: (selection: PlannerSelection) => void;
}

export const PlannerMap = ({ itinerary, selection, pickMode, visible = true, onPick, onSelect }: PlannerMapProps) => {
  const theme = useTheme();
  const mapRef = useRef<MapRef>(null);
  const orderedStops = useMemo(() => [...itinerary.stops].sort((a, b) => a.order - b.order), [itinerary.stops]);
  const legs = useMemo(
    () => buildLegFeatures(itinerary, theme, selection?.type === "leg" ? selection.id : null),
    [itinerary, theme, selection]);

  const returnDash = getLegDirectionStyle(theme, "return").dashArray ?? [1, 0];
  const localDash = getLegDirectionStyle(theme, "local").dashArray ?? [1, 0];

  const locationSignature = orderedStops.map((stop) => `${stop.location.lat},${stop.location.lng}`).join("|");
  const fittedSignature = useRef(locationSignature);
  const initialBounds = useRef(boundsOf(orderedStops.map((stop) => stop.location)));

  useEffect(() => {
    if (fittedSignature.current === locationSignature) return;
    fittedSignature.current = locationSignature;
    const bounds = boundsOf(orderedStops.map((stop) => stop.location));
    if (bounds) mapRef.current?.fitBounds(bounds, { ...FIT_OPTIONS, animate: false });
    // refit only when stop locations change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locationSignature]);

  useEffect(() => {
    if (selection?.type === "stop") {
      const stop = itinerary.stops.find((item) => item.id === selection.id);
      if (stop) {
        mapRef.current?.flyTo({ center: [stop.location.lng, stop.location.lat], zoom: 12, duration: 800 });
      }
      return;
    }

    if (selection?.type === "leg") {
      const leg = itinerary.legs.find((item) => item.id === selection.id);
      if (!leg) return;
      const fromStop = itinerary.stops.find((stop) => stop.id === leg.fromStopId);
      const toStop = itinerary.stops.find((stop) => stop.id === leg.toStopId);
      if (fromStop && toStop) {
        const bounds = boundsOf([fromStop.location, toStop.location]);
        if (bounds) mapRef.current?.fitBounds(bounds, FIT_OPTIONS);
      }
    }
    // focus only when the selected item changes, so refetches keep the user's pan and zoom
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selection?.type, selection?.id]);

  useEffect(() => {
    if (!visible) return;
    const frame = window.requestAnimationFrame(() => mapRef.current?.resize());
    return () => window.cancelAnimationFrame(frame);
  }, [visible]);

  const handleClick = (event: MapLayerMouseEvent) => {
    const legId = event.features?.[0]?.properties?.legId as string | undefined;
    if (legId) {
      onSelect({ type: "leg", id: legId });
      return;
    }
    if (pickMode) onPick({ lat: event.lngLat.lat, lng: event.lngLat.lng });
  };

  return (
    <Box data-testid="planner-map" sx={{ position: "relative", width: "100%", height: "100%", minHeight: 240 }}>
      <Map
        ref={mapRef}
        mapStyle={OPEN_FREE_MAP_STYLE_URL}
        initialViewState={initialBounds.current ? { bounds: initialBounds.current, fitBoundsOptions: FIT_OPTIONS } : DEFAULT_VIEW}
        attributionControl={false}
        interactiveLayerIds={LEG_LAYER_IDS}
        cursor={pickMode ? "crosshair" : undefined}
        onClick={handleClick}
        style={{ width: "100%", height: "100%" }}
      >
        <NavigationControl position="top-left" />
        <Source id="legs" type="geojson" data={legs}>
          <Layer id="legs-outbound" type="line" filter={["==", ["get", "direction"], "outbound"]} layout={LINE_LAYOUT}
            paint={{ "line-color": ["get", "color"], "line-width": ["get", "width"], "line-offset": LEG_LINE_OFFSETS.outbound }} />
          <Layer id="legs-return" type="line" filter={["==", ["get", "direction"], "return"]} layout={LINE_LAYOUT}
            paint={{ "line-color": ["get", "color"], "line-width": ["get", "width"], "line-dasharray": returnDash, "line-offset": LEG_LINE_OFFSETS.return }} />
          <Layer id="legs-local" type="line" filter={["==", ["get", "direction"], "local"]} layout={LINE_LAYOUT}
            paint={{ "line-color": ["get", "color"], "line-width": ["get", "width"], "line-dasharray": localDash, "line-offset": LEG_LINE_OFFSETS.local }} />
        </Source>
        {orderedStops.map((stop, index) => {
          const selected = selection?.type === "stop" && selection.id === stop.id;
          return (
            <Marker key={stop.id} longitude={stop.location.lng} latitude={stop.location.lat} anchor="center">
              <Box
                role="button"
                aria-label={stop.name}
                data-testid={`stop-marker-${index + 1}`}
                onClick={(event) => { event.stopPropagation(); onSelect({ type: "stop", id: stop.id }); }}
                sx={{
                  width: 28,
                  height: 28,
                  borderRadius: "50%",
                  bgcolor: selected ? theme.palette.secondary.main : theme.palette.primary.main,
                  color: selected ? theme.palette.secondary.contrastText : theme.palette.primary.contrastText,
                  border: `2px solid ${theme.palette.background.paper}`,
                  boxShadow: theme.shadows[3],
                  textAlign: "center",
                  lineHeight: "24px",
                  fontWeight: theme.typography.fontWeightBold,
                  fontSize: theme.typography.caption.fontSize,
                  cursor: "pointer",
                }}
              >
                {index + 1}
              </Box>
            </Marker>
          );
        })}
        {itinerary.places.map((place) => {
          const selected = selection?.type === "place" && selection.id === place.id;
          const PinIcon = place.isMustVisit ? StarIcon : PlaceIcon;
          return (
            <Marker key={place.id} longitude={place.location.lng} latitude={place.location.lat} anchor="bottom">
              <PinIcon
                aria-label={place.name}
                data-testid={`place-marker-${place.id}`}
                onClick={(event) => { event.stopPropagation(); onSelect({ type: "place", id: place.id }); }}
                sx={{
                  cursor: "pointer",
                  fontSize: selected ? 40 : 32,
                  color: place.isVisited ? theme.palette.success.main : theme.palette.error.main,
                  filter: `drop-shadow(0 1px 1px ${theme.palette.action.disabled})`,
                }}
              />
            </Marker>
          );
        })}
      </Map>
      <MapAttribution />
    </Box>
  );
};

export default PlannerMap;
