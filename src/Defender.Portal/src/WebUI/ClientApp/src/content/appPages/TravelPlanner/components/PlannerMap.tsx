import { useEffect, useMemo, useRef } from "react";
import { Box, useMediaQuery, useTheme } from "@mui/material";
import PlaceIcon from "@mui/icons-material/Place";
import StarIcon from "@mui/icons-material/Star";
import { GeolocateControl, Layer, Map, Marker, NavigationControl, Source } from "@vis.gl/react-maplibre";
import type { MapLayerMouseEvent, MapRef } from "@vis.gl/react-maplibre";
import type { FeatureCollection, LineString } from "geojson";
import type { TravelItinerary } from "src/api/travelItinerary";
import { TOUCH_TARGET_SIZE_PX } from "src/components/Buttons/buttonLayouts";
import { boundsOf } from "../geometry";
import { buildLegFeatures } from "../legFeatures";
import { OPEN_FREE_MAP_STYLE_URL, configureMapWorker } from "../mapStyle";
import { LEG_LINE_OFFSETS, getLegDirectionStyle } from "../legDirectionStyle";
import type { PickMode, PlannerMapDraft, PlannerSelection } from "../selection";
import { MapAttribution } from "./MapAttribution";

const LEG_LAYER_IDS = ["legs-outbound", "legs-return", "legs-local"];
const FIT_OPTIONS = { padding: 60, maxZoom: 12 };
const LINE_LAYOUT = { "line-cap": "butt", "line-join": "round" } as const;
const STOP_MARKER_SIZE = 28;
const GEOLOCATE_POSITION_OPTIONS = { enableHighAccuracy: true };
const DEFAULT_VIEW = { longitude: 21.0122, latitude: 52.2297, zoom: 4 };

configureMapWorker();

export interface PlannerMapProps {
  itinerary: TravelItinerary;
  selection: PlannerSelection | null;
  pickMode: PickMode;
  draft: PlannerMapDraft | null;
  connectingFromStopId: string | null;
  busy?: boolean;
  visible?: boolean;
  onPick: (point: { lat: number; lng: number }) => void;
  onSelect: (selection: PlannerSelection) => void;
  onConnectStop: (stopId: string) => void;
}

export const PlannerMap = ({ itinerary, selection, pickMode, draft, connectingFromStopId, busy, visible = true, onPick, onSelect, onConnectStop }: PlannerMapProps) => {
  const theme = useTheme();
  const prefersReducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)", { noSsr: true });
  const mapRef = useRef<MapRef>(null);
  const orderedStops = useMemo(() => [...itinerary.stops].sort((a, b) => a.order - b.order), [itinerary.stops]);
  const legs = useMemo(
    () => buildLegFeatures(itinerary, theme, selection?.type === "leg" ? selection.id : null),
    [itinerary, theme, selection]);

  const returnDash = getLegDirectionStyle(theme, "return").dashArray ?? [1, 0];
  const localDash = getLegDirectionStyle(theme, "local").dashArray ?? [1, 0];
  const draftLeg = useMemo<FeatureCollection<LineString> | null>(() => draft?.type === "leg"
    ? {
        type: "FeatureCollection",
        features: [{
          type: "Feature",
          properties: {},
          geometry: { type: "LineString", coordinates: [[draft.from.lng, draft.from.lat], [draft.to.lng, draft.to.lat]] },
        }],
      }
    : null, [draft]);

  const locationSignature = orderedStops.map((stop) => `${stop.location.lat},${stop.location.lng}`).join("|");
  const fittedSignature = useRef(locationSignature);
  const initialBounds = useRef(boundsOf(orderedStops.map((stop) => stop.location)));
  const draftSignature = draft?.type === "leg"
    ? `leg:${draft.from.lat},${draft.from.lng}:${draft.to.lat},${draft.to.lng}`
    : draft ? `${draft.type}:${draft.location.lat},${draft.location.lng}` : null;
  const focusedDraftSignature = useRef<string | null>(null);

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
        mapRef.current?.flyTo({ center: [stop.location.lng, stop.location.lat], zoom: 12, duration: prefersReducedMotion ? 0 : 800 });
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
      if (bounds) mapRef.current?.fitBounds(bounds, prefersReducedMotion ? { ...FIT_OPTIONS, animate: false } : FIT_OPTIONS);
      }
    }
    // focus only when the selected item changes, so refetches keep the user's pan and zoom
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selection?.type, selection?.id, prefersReducedMotion]);

  useEffect(() => {
    if (!visible || !draftSignature || focusedDraftSignature.current === draftSignature) return;
    focusedDraftSignature.current = draftSignature;
    if (draft?.type === "leg") {
      const bounds = boundsOf([draft.from, draft.to]);
      if (bounds) mapRef.current?.fitBounds(bounds, prefersReducedMotion ? { ...FIT_OPTIONS, animate: false } : FIT_OPTIONS);
      return;
    }
    if (draft) {
      mapRef.current?.flyTo({ center: [draft.location.lng, draft.location.lat], zoom: 12, duration: prefersReducedMotion ? 0 : 800 });
    }
  }, [draft, draftSignature, prefersReducedMotion, visible]);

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
    if (pickMode === "stop" || pickMode === "place") onPick({ lat: event.lngLat.lat, lng: event.lngLat.lng });
  };

  const activateStop = (stopId: string) => {
    if (busy) return;
    if (pickMode === "connect") onConnectStop(stopId);
    else onSelect({ type: "stop", id: stopId });
  };

  const handleMarkerKeyDown = (event: React.KeyboardEvent<HTMLDivElement>, stopId: string) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    event.stopPropagation();
    activateStop(stopId);
  };

  return (
    <Box
      data-testid="planner-map"
      sx={{
        position: "relative",
        width: "100%",
        height: "100%",
        minHeight: 240,
        [theme.breakpoints.down("sm")]: {
          "& .maplibregl-ctrl-group button": { width: TOUCH_TARGET_SIZE_PX, height: TOUCH_TARGET_SIZE_PX },
        },
      }}
    >
      <Map
        ref={mapRef}
        mapStyle={OPEN_FREE_MAP_STYLE_URL}
        initialViewState={initialBounds.current ? { bounds: initialBounds.current, fitBoundsOptions: FIT_OPTIONS } : DEFAULT_VIEW}
        attributionControl={false}
        interactiveLayerIds={LEG_LAYER_IDS}
        cursor={pickMode === "stop" || pickMode === "place" ? "crosshair" : undefined}
        onClick={handleClick}
        style={{ width: "100%", height: "100%" }}
      >
        <NavigationControl position="bottom-right" />
        <GeolocateControl position="top-right" trackUserLocation showAccuracyCircle positionOptions={GEOLOCATE_POSITION_OPTIONS} />
        <Source id="legs" type="geojson" data={legs}>
          <Layer id="legs-outbound" type="line" filter={["==", ["get", "direction"], "outbound"]} layout={LINE_LAYOUT}
            paint={{ "line-color": ["get", "color"], "line-width": ["get", "width"], "line-offset": LEG_LINE_OFFSETS.outbound }} />
          <Layer id="legs-return" type="line" filter={["==", ["get", "direction"], "return"]} layout={LINE_LAYOUT}
            paint={{ "line-color": ["get", "color"], "line-width": ["get", "width"], "line-dasharray": returnDash, "line-offset": LEG_LINE_OFFSETS.return }} />
          <Layer id="legs-local" type="line" filter={["==", ["get", "direction"], "local"]} layout={LINE_LAYOUT}
            paint={{ "line-color": ["get", "color"], "line-width": ["get", "width"], "line-dasharray": localDash, "line-offset": LEG_LINE_OFFSETS.local }} />
        </Source>
        {draftLeg && (
          <Source id="draft-leg" type="geojson" data={draftLeg}>
            <Layer id="draft-leg-line" type="line" layout={LINE_LAYOUT}
              paint={{ "line-color": theme.palette.info.main, "line-width": 3, "line-dasharray": [2, 2] }} />
          </Source>
        )}
        {orderedStops.map((stop, index) => {
          const selected = selection?.type === "stop" && selection.id === stop.id;
          const connecting = connectingFromStopId === stop.id;
          return (
            <Marker key={stop.id} longitude={stop.location.lng} latitude={stop.location.lat} anchor="center">
              <Box
                role="button"
                aria-label={stop.name}
                aria-pressed={selected || connecting}
                aria-disabled={busy || undefined}
                tabIndex={busy ? -1 : 0}
                data-testid={`stop-marker-${index + 1}`}
                onClick={(event) => { event.stopPropagation(); activateStop(stop.id); }}
                onKeyDown={(event) => handleMarkerKeyDown(event, stop.id)}
                sx={{ position: "relative", width: TOUCH_TARGET_SIZE_PX, height: TOUCH_TARGET_SIZE_PX, cursor: "pointer" }}
              >
                <Box
                  sx={{
                    position: "absolute",
                    top: "50%",
                    left: "50%",
                    width: STOP_MARKER_SIZE,
                    height: STOP_MARKER_SIZE,
                    transform: "translate(-50%, -50%)",
                    borderRadius: "50%",
                    bgcolor: connecting ? theme.palette.info.main : selected ? theme.palette.secondary.main : theme.palette.primary.main,
                    color: connecting ? theme.palette.info.contrastText : selected ? theme.palette.secondary.contrastText : theme.palette.primary.contrastText,
                    border: `2px solid ${theme.palette.background.paper}`,
                    boxShadow: theme.shadows[3],
                    textAlign: "center",
                    lineHeight: "24px",
                    fontWeight: theme.typography.fontWeightBold,
                    fontSize: theme.typography.caption.fontSize,
                    boxSizing: "border-box",
                  }}
                >
                  {index + 1}
                </Box>
              </Box>
            </Marker>
          );
        })}
        {itinerary.places.map((place) => {
          const selected = selection?.type === "place" && selection.id === place.id;
          const PinIcon = place.isMustVisit ? StarIcon : PlaceIcon;
          return (
            <Marker key={place.id} longitude={place.location.lng} latitude={place.location.lat} anchor="bottom">
              <Box
                role="button"
                aria-label={place.name}
                aria-pressed={selected}
                aria-disabled={busy || undefined}
                tabIndex={busy ? -1 : 0}
                data-testid={`place-marker-${place.id}`}
                onClick={(event) => { event.stopPropagation(); if (!busy) onSelect({ type: "place", id: place.id }); }}
                onKeyDown={(event) => {
                  if (event.key !== "Enter" && event.key !== " ") return;
                  event.preventDefault();
                  event.stopPropagation();
                  if (!busy) onSelect({ type: "place", id: place.id });
                }}
                sx={{ cursor: busy ? "default" : "pointer", lineHeight: 0, px: 0.5, pt: 1 }}
              >
                <PinIcon
                  aria-hidden="true"
                  sx={{
                    fontSize: selected ? 40 : 32,
                    color: place.isVisited ? theme.palette.success.main : theme.palette.error.main,
                    filter: `drop-shadow(0 1px 1px ${theme.palette.action.disabled})`,
                  }}
                />
              </Box>
            </Marker>
          );
        })}
        {draft && draft.type !== "leg" && (
          <Marker longitude={draft.location.lng} latitude={draft.location.lat} anchor="bottom">
            <Box role="img" aria-label={draft.name} sx={{ color: theme.palette.info.main, lineHeight: 0 }}>
              <PlaceIcon sx={{ fontSize: 40, filter: `drop-shadow(0 1px 1px ${theme.palette.action.disabled})` }} />
            </Box>
          </Marker>
        )}
      </Map>
      <MapAttribution />
    </Box>
  );
};

export default PlannerMap;
