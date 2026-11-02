import { useCallback, useRef, useState } from "react";
import { Alert, Box, Button, CircularProgress, Paper, Typography, useMediaQuery, useTheme } from "@mui/material";
import Grid from "@mui/material/Grid";
import PlaceIcon from "@mui/icons-material/Place";
import StarIcon from "@mui/icons-material/Star";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate, useParams } from "react-router";
import { GeoPoint, GeoSearchResult, ItineraryPlaceInput, ItineraryStopInput, travelGeoApi } from "src/api/travelItinerary";
import { EditorDrawer } from "./components/EditorDrawer";
import { GeoSearchBox } from "./components/GeoSearchBox";
import { LegEditor } from "./components/LegEditor";
import { PlaceEditor } from "./components/PlaceEditor";
import { PlannerHeader } from "./components/PlannerHeader";
import { PlannerMap } from "./components/PlannerMap";
import { PlannerPanels } from "./components/PlannerPanels";
import { StopEditor } from "./components/StopEditor";
import { StopList } from "./components/StopList";
import { WarningList } from "./components/WarningList";
import { useMapVisibility } from "./hooks/useMapVisibility";
import { useTravelItinerary } from "./hooks/useTravelItinerary";
import { classifyLegDirections } from "./legDirection";
import type { PickMode, PlannerSelection } from "./selection";
import { TravelTimeline } from "./timeline/TravelTimeline";
import { formatTripDateRange, getTripDateRange } from "./tripDates";

const MOBILE_MAP_HEIGHT = 320;
const HEADER_HEIGHT = 64;
const ROW_SPACING = 1.5;

const coordinateLabel = (point: GeoPoint) => `${point.lat.toFixed(4)}, ${point.lng.toFixed(4)}`;

const stopInputFromResult = (result: GeoSearchResult): ItineraryStopInput => ({
  name: result.name,
  kind: result.suggestedKind,
  location: result.location,
  address: result.label ?? null,
  timeZoneId: result.timeZoneId ?? null,
  arriveAt: null,
  departAt: null,
  notes: null,
  hotelRef: null,
});

const placeInputFromResult = (result: GeoSearchResult | null, point: GeoPoint): ItineraryPlaceInput => ({
  name: result?.name ?? coordinateLabel(point),
  location: point,
  category: null,
  nearStopId: null,
  plannedStart: null,
  plannedDurationMinutes: null,
  isMustVisit: false,
  isVisited: false,
  url: null,
  notes: null,
});

export default function TravelPlannerPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const eventTitle = (useLocation().state as { eventTitle?: string } | null)?.eventTitle;
  const { eventId = "" } = useParams();
  const theme = useTheme();
  const isDesktop = useMediaQuery(theme.breakpoints.up("md"), { noSsr: true });
  const { mapVisible, toggleMap } = useMapVisibility(isDesktop);
  const planner = useTravelItinerary(eventId);
  const { itinerary } = planner;
  const [selection, setSelection] = useState<PlannerSelection | null>(null);
  const [requestedPickMode, setPickMode] = useState<PickMode>(null);
  const pickMode = mapVisible ? requestedPickMode : null;
  const pendingRemoveStopId = useRef<string | null>(null);

  const searchGeo = useCallback(
    (query: string, signal: AbortSignal) => travelGeoApi.search(query, { limit: 5, lang: i18n.language, autocomplete: true, signal }),
    [i18n.language]);

  const reverseLookup = async (point: GeoPoint): Promise<GeoSearchResult | null> => {
    try {
      return await travelGeoApi.reverse(point);
    } catch {
      return null;
    }
  };

  const handlePick = async (point: GeoPoint) => {
    const result = await reverseLookup(point);
    if (pickMode === "place") {
      await planner.addPlace(placeInputFromResult(result, point));
      return;
    }
    await planner.addStop(result
      ? { ...stopInputFromResult(result), location: point }
      : { ...stopInputFromResult({ name: coordinateLabel(point), location: point, suggestedKind: "Place", source: "" }) });
  };

  const handleRemoveStop = (stopId: string) => {
    pendingRemoveStopId.current = stopId;
    void planner.removeStop(stopId, false);
  };

  if (planner.loading && !itinerary) {
    return <Grid container sx={{ p: 4, justifyContent: "center" }}><CircularProgress aria-label={t("travelPlanner:loading")} /></Grid>;
  }

  if (!itinerary) {
    return (
      <Grid container spacing={2} sx={{ p: 2 }}>
        <Grid size={12}><Alert severity="error">{t("travelPlanner:errors.load")}</Alert></Grid>
        <Grid size={12}><Button variant="outlined" onClick={() => void planner.reload()}>{t("travelPlanner:actions.retry")}</Button></Grid>
      </Grid>
    );
  }

  const selectedStop = selection?.type === "stop" ? itinerary.stops.find((stop) => stop.id === selection.id) : undefined;
  const selectedLeg = selection?.type === "leg" ? itinerary.legs.find((leg) => leg.id === selection.id) : undefined;
  const selectedPlace = selection?.type === "place" ? itinerary.places.find((place) => place.id === selection.id) : undefined;
  const selectedLegFrom = selectedLeg ? itinerary.stops.find((stop) => stop.id === selectedLeg.fromStopId) : undefined;
  const selectedLegTo = selectedLeg ? itinerary.stops.find((stop) => stop.id === selectedLeg.toStopId) : undefined;
  const closeEditor = () => setSelection(null);
  const unscopedWarnings = itinerary.warnings.filter((warning) => warning.stopIds.length === 0 && warning.legIds.length === 0);
  const directions = classifyLegDirections(itinerary);
  const tripRange = getTripDateRange(itinerary);
  const tripDates = tripRange
    ? formatTripDateRange(tripRange, i18n.language, itinerary.defaultTimeZoneId, (start, end) => t("travelPlanner:tripDates", { start, end }))
    : null;
  const editorOpen = Boolean(selectedStop || (selectedLeg && selectedLegFrom && selectedLegTo) || selectedPlace);
  const editorDrawerTopOffset = `calc(${theme.header.height} + ${theme.spacing(1)} + ${HEADER_HEIGHT}px + ${theme.spacing(ROW_SPACING)})`;
  const panelLayout = isDesktop && mapVisible ? "tabs" : "columns";

  const stopsPanel = (
    <Grid container spacing={1.5}>
      <Grid size={12}>
        {itinerary.stops.length === 0
          ? <Typography variant="body2" color="text.secondary">{t("travelPlanner:stops.empty")}</Typography>
          : <StopList
              stops={itinerary.stops}
              legs={itinerary.legs}
              warnings={itinerary.warnings}
              selection={selection}
              directions={directions}
              disabled={planner.busy}
              onSelect={setSelection}
              onReorder={(stopIds) => void planner.reorderStops(stopIds)}
              onRemoveStop={handleRemoveStop}
            />}
      </Grid>
      {itinerary.places.length > 0 && (
        <Grid size={12} container spacing={0.5}>
          <Grid size={12}><Typography variant="subtitle2">{t("travelPlanner:places.title")}</Typography></Grid>
          {itinerary.places.map((place) => (
            <Grid key={place.id} size={12}>
              <Button
                size="small"
                color={selection?.type === "place" && selection.id === place.id ? "primary" : "inherit"}
                startIcon={place.isMustVisit ? <StarIcon fontSize="small" /> : <PlaceIcon fontSize="small" />}
                onClick={() => setSelection({ type: "place", id: place.id })}
                sx={{ textTransform: "none" }}
              >
                {place.name}
              </Button>
            </Grid>
          ))}
        </Grid>
      )}
    </Grid>
  );

  const errorAlert = planner.error && planner.error.kind !== "load" && (
    <Alert
      severity={planner.error.kind === "stopHasLegs" ? "warning" : "error"}
      onClose={planner.dismissError}
      action={planner.error.kind === "stopHasLegs" && pendingRemoveStopId.current ? (
        <Button color="inherit" size="small" onClick={() => void planner.removeStop(pendingRemoveStopId.current!, true)}>
          {t("travelPlanner:errors.removeWithLegs")}
        </Button>
      ) : undefined}
    >
      {t(`travelPlanner:errors.${planner.error.kind}`)}
    </Alert>
  );

  const toolbar = (
    <Grid container spacing={1}>
      {errorAlert && <Grid size={12}>{errorAlert}</Grid>}
      <Grid size={12}>
        <GeoSearchBox search={searchGeo} disabled={planner.busy} onSelect={(result) => void planner.addStop(stopInputFromResult(result))} />
      </Grid>
      {unscopedWarnings.length > 0 && <Grid size={12}><WarningList warnings={unscopedWarnings} /></Grid>}
    </Grid>
  );

  return (
    <Grid
      container
      spacing={ROW_SPACING}
      data-testid="travel-planner-page"
      sx={{
        height: { md: `calc(100vh - ${theme.header.height} - ${theme.spacing(2)})` },
        overflow: { md: "hidden" },
        alignContent: "flex-start",
      }}
    >
      <Grid size={12} sx={{ height: { md: HEADER_HEIGHT } }}>
        <PlannerHeader
          eventTitle={eventTitle}
          tripDates={tripDates}
          distanceKm={Math.round(itinerary.totals.totalDistanceMeters / 1000)}
          transitHours={Math.round(itinerary.totals.transitSeconds / 360) / 10}
          mapVisible={mapVisible}
          pickMode={pickMode}
          onBack={() => navigate("/travel-calendar")}
          onToggleMap={toggleMap}
          onPickModeChange={setPickMode}
        />
      </Grid>

      <Grid size={12} sx={{ height: { md: `calc(100% - ${HEADER_HEIGHT}px - ${theme.spacing(ROW_SPACING)})` } }}>
        <Grid container spacing={1.5} wrap={isDesktop ? "nowrap" : "wrap"} sx={{ height: { md: "100%" } }}>
          <Grid size={{ xs: 12, md: mapVisible ? 5 : 12 }} sx={{ height: { md: "100%" }, minWidth: 0, order: { xs: 1, md: 0 } }}>
            <PlannerPanels
              layout={panelLayout}
              toolbar={toolbar}
              panels={{
                timeline: <TravelTimeline itinerary={itinerary} selection={selection} onSelect={setSelection} section="timeline" showTitle={false} />,
                stops: stopsPanel,
                totals: <TravelTimeline itinerary={itinerary} onSelect={setSelection} section="totals" showTitle={false} />,
              }}
            />
          </Grid>

          <Grid size={{ xs: 12, md: 7 }} hidden={!mapVisible} data-testid="planner-map-pane" sx={{ height: { xs: MOBILE_MAP_HEIGHT, md: "100%" }, minWidth: 0, order: { xs: 0, md: 1 } }}>
            <Box sx={{ position: "relative", height: "100%", borderRadius: 1, overflow: "hidden" }}>
              <PlannerMap itinerary={itinerary} selection={selection} pickMode={pickMode} visible={mapVisible} onSelect={setSelection} onPick={(point) => void handlePick(point)} />
              {pickMode && (
                <Paper elevation={3} sx={{ position: "absolute", top: 8, left: 56, px: 1.5, py: 0.5 }}>
                  <Typography variant="caption">{t("travelPlanner:pickHint")}</Typography>
                </Paper>
              )}
            </Box>
          </Grid>
        </Grid>
      </Grid>

      <EditorDrawer open={editorOpen} top={{ xs: theme.header.height, md: editorDrawerTopOffset }}>
        {selectedStop && (
          <StopEditor stop={selectedStop} busy={planner.busy} onClose={closeEditor}
            onSave={async (stop) => { if (await planner.updateStop(selectedStop.id, stop)) closeEditor(); }} />
        )}
        {selectedLeg && selectedLegFrom && selectedLegTo && (
          <LegEditor leg={selectedLeg} fromStop={selectedLegFrom} toStop={selectedLegTo} warnings={itinerary.warnings} busy={planner.busy} onClose={closeEditor}
            onSave={async (leg) => { if (await planner.updateLeg(selectedLeg.id, leg)) closeEditor(); }}
            onRemove={async () => { if (await planner.removeLeg(selectedLeg.id)) closeEditor(); }}
            onComputeRoute={() => void planner.computeLegRoute(selectedLeg.id)} />
        )}
        {selectedPlace && (
          <PlaceEditor place={selectedPlace} stops={itinerary.stops} busy={planner.busy} onClose={closeEditor}
            onSave={async (place) => { if (await planner.updatePlace(selectedPlace.id, place)) closeEditor(); }}
            onRemove={async () => { if (await planner.removePlace(selectedPlace.id)) closeEditor(); }} />
        )}
      </EditorDrawer>
    </Grid>
  );
}
