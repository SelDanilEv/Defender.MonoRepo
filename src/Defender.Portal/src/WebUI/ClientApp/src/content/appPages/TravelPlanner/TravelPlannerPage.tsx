import { useCallback, useRef, useState } from "react";
import { Alert, Box, Button, CircularProgress, IconButton, ToggleButton, Typography } from "@mui/material";
import Grid from "@mui/material/Grid";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams } from "react-router";
import { GeoPoint, GeoSearchResult, ItineraryPlaceInput, ItineraryStopInput, travelGeoApi } from "src/api/travelItinerary";
import { GeoSearchBox } from "./components/GeoSearchBox";
import { LegEditor } from "./components/LegEditor";
import { PlaceEditor } from "./components/PlaceEditor";
import { PlannerMap } from "./components/PlannerMap";
import { StopEditor } from "./components/StopEditor";
import { StopList } from "./components/StopList";
import { WarningList } from "./components/WarningList";
import { useTravelItinerary } from "./hooks/useTravelItinerary";
import type { PickMode, PlannerSelection } from "./selection";
import { TravelTimeline } from "./timeline/TravelTimeline";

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
  const { eventId = "" } = useParams();
  const planner = useTravelItinerary(eventId);
  const { itinerary } = planner;
  const [selection, setSelection] = useState<PlannerSelection | null>(null);
  const [pickMode, setPickMode] = useState<PickMode>(null);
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

  return (
    <Grid container spacing={2} sx={{ p: 2 }} data-testid="travel-planner-page">
      <Grid size={12} container spacing={1} sx={{ alignItems: "center" }}>
        <Grid>
          <IconButton aria-label={t("travelPlanner:actions.back")} onClick={() => navigate("/travel-calendar")}><ArrowBackIcon /></IconButton>
        </Grid>
        <Grid size="grow"><Typography variant="h5">{t("travelPlanner:title")}</Typography></Grid>
        <Grid>
          <Typography variant="body2" color="text.secondary">
            {t("travelPlanner:totals", {
              distance: Math.round(itinerary.totals.totalDistanceMeters / 1000),
              hours: Math.round(itinerary.totals.transitSeconds / 360) / 10,
            })}
          </Typography>
        </Grid>
      </Grid>

      {planner.error && planner.error.kind !== "load" && (
        <Grid size={12}>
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
        </Grid>
      )}

      <Grid size={{ xs: 12, md: 4 }}  container spacing={1.5} sx={{ alignContent: "start" }}>
        <Grid size={12}>
          <GeoSearchBox search={searchGeo} disabled={planner.busy} onSelect={(result) => void planner.addStop(stopInputFromResult(result))} />
        </Grid>
        <Grid size={12} container spacing={1}>
          <Grid>
            <ToggleButton size="small" value="stop" selected={pickMode === "stop"} onChange={() => setPickMode(pickMode === "stop" ? null : "stop")}>
              {t("travelPlanner:actions.pickStop")}
            </ToggleButton>
          </Grid>
          <Grid>
            <ToggleButton size="small" value="place" selected={pickMode === "place"} onChange={() => setPickMode(pickMode === "place" ? null : "place")}>
              {t("travelPlanner:actions.pickPlace")}
            </ToggleButton>
          </Grid>
        </Grid>
        {pickMode && <Grid size={12}><Typography variant="caption" color="text.secondary">{t("travelPlanner:pickHint")}</Typography></Grid>}
        <Grid size={12}><WarningList warnings={unscopedWarnings} /></Grid>
        <Grid size={12}>
          {itinerary.stops.length === 0
            ? <Typography variant="body2" color="text.secondary">{t("travelPlanner:stops.empty")}</Typography>
            : <StopList
                stops={itinerary.stops}
                legs={itinerary.legs}
                warnings={itinerary.warnings}
                selection={selection}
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
                <Button size="small" onClick={() => setSelection({ type: "place", id: place.id })}>{place.name}</Button>
              </Grid>
            ))}
          </Grid>
        )}
        <Grid size={12}>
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
        </Grid>
      </Grid>

      <Grid size={{ xs: 12, md: 8 }}>
        <Box sx={{ height: { xs: 420, md: "calc(100vh - 180px)" }, borderRadius: 1, overflow: "hidden" }}>
          <PlannerMap itinerary={itinerary} selection={selection} pickMode={pickMode} onSelect={setSelection} onPick={(point) => void handlePick(point)} />
        </Box>
      </Grid>

      <Grid size={12}>
        <TravelTimeline itinerary={itinerary} onSelect={setSelection} />
      </Grid>
    </Grid>
  );
}
