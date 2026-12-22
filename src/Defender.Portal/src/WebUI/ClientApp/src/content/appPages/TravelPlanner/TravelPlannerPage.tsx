import { useCallback, useRef, useState } from "react";
import { Alert, Box, Button, CircularProgress, FormControlLabel, Paper, Switch, ToggleButton, Typography, useMediaQuery, useTheme } from "@mui/material";
import Grid from "@mui/material/Grid";
import AddLocationAltOutlinedIcon from "@mui/icons-material/AddLocationAltOutlined";
import AltRouteOutlinedIcon from "@mui/icons-material/AltRouteOutlined";
import PlaceIcon from "@mui/icons-material/Place";
import PushPinOutlinedIcon from "@mui/icons-material/PushPinOutlined";
import StarIcon from "@mui/icons-material/Star";
import { useTranslation } from "react-i18next";
import { useSelector } from "react-redux";
import { useLocation, useNavigate, useParams } from "react-router";
import { travelGeoApi } from "src/api/travelItinerary";
import { touchTargetLayout } from "src/components/Buttons/buttonLayouts";
import type { GeoPoint, GeoSearchResult, ItineraryStop } from "src/api/travelItinerary";
import { EditorDrawer } from "./components/EditorDrawer";
import { GeoSearchBox } from "./components/GeoSearchBox";
import { LegEditor } from "./components/LegEditor";
import { PlaceEditor } from "./components/PlaceEditor";
import { PlannerHeader } from "./components/PlannerHeader";
import { PlannerMap } from "./components/PlannerMap";
import { PanelSection, PlannerPanel } from "./components/PlannerPanels";
import { PlannerDraftEditor } from "./components/PlannerDraftEditor";
import { StopEditor } from "./components/StopEditor";
import { StopList } from "./components/StopList";
import { WarningIndicator } from "./components/WarningIndicator";
import { useElementHeight } from "./hooks/useElementHeight";
import { useMapVisibility } from "./hooks/useMapVisibility";
import { GAP_VISIBILITY_STORAGE_KEY, useStoredVisibility } from "./hooks/useStoredVisibility";
import { usePlannerDrafts } from "./hooks/usePlannerDrafts";
import { useTravelItinerary } from "./hooks/useTravelItinerary";
import type { RootState } from "src/state/store";
import { classifyLegDirections } from "./legDirection";
import type { PickMode, PlannerDraft, PlannerSelection } from "./selection";
import { TravelTimeline } from "./timeline/TravelTimeline";
import { formatTripDateRange, getTripDateRange } from "./tripDates";

const MOBILE_MAP_HEIGHT = 320;
const DESKTOP_MAP_SHARE = "60%";
const DESKTOP_MAP_MIN_HEIGHT = 400;
const HEADER_MIN_HEIGHT = 88;
const ROW_SPACING = 1.5;
const EMPTY_STOPS: ItineraryStop[] = [];

export default function TravelPlannerPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const eventTitle = (useLocation().state as { eventTitle?: string } | null)?.eventTitle;
  const { eventId = "" } = useParams();
  const theme = useTheme();
  const isDesktop = useMediaQuery(theme.breakpoints.up("md"), { noSsr: true });
  const { mapVisible, toggleMap } = useMapVisibility();
  const toolbarSlot = useElementHeight();
  const planner = useTravelItinerary(eventId);
  const { itinerary } = planner;
  const userId = useSelector((state: RootState) => state.session.user.id);
  const isOwner = Boolean(itinerary && userId === itinerary.ownerUserId);
  const drafts = usePlannerDrafts(itinerary?.stops ?? EMPTY_STOPS);
  const { draft, mapDraft, connectingFromStopId } = drafts;
  const [selection, setSelection] = useState<PlannerSelection | null>(null);
  const [previewItem, setPreviewItem] = useState<PlannerSelection | null>(null);
  const { visible: gapsVisible, setVisible: setGapsVisible } = useStoredVisibility(GAP_VISIBILITY_STORAGE_KEY);
  const [requestedPickMode, setPickMode] = useState<PickMode>(null);
  const pickMode = isOwner && mapVisible && !draft && !planner.busy ? requestedPickMode : null;
  const pendingRemoveStopId = useRef<string | null>(null);

  const searchGeo = useCallback(
    (query: string, signal: AbortSignal) => travelGeoApi.search(query, { limit: 5, lang: i18n.language, autocomplete: true, signal }),
    [i18n.language]);

  const handlePick = (point: GeoPoint) => {
    if (!isOwner) return;
    setSelection(null);
    void drafts.pickLocation(point, pickMode);
  };
  const handlePickModeChange = (mode: PickMode) => {
    if (!isOwner) return;
    drafts.cancelPendingPick();
    setPickMode(mode);
    if (mode) setSelection(null);
  };
  const handleSearchSelect = (result: GeoSearchResult) => {
    if (!isOwner) return;
    drafts.selectSearchResult(result, requestedPickMode === "place" ? "place" : "stop");
    setSelection(null);
    setPickMode(null);
  };
  const handleConnectStop = (stopId: string) => {
    if (!isOwner || !itinerary) return;
    if (drafts.connectStop(stopId, pickMode, itinerary.stops)) {
      setSelection(null);
      setPickMode(null);
    }
  };
  const discardDraft = () => {
    drafts.discardDraft();
    setPickMode(null);
  };

  const handleRemoveStop = (stopId: string) => {
    if (!isOwner) return;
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

  const saveDraft = async (draftToSave: PlannerDraft | null = draft) => {
    if (!isOwner || !draftToSave || planner.busy) return;

    if (draftToSave.type === "stop") {
      const saved = await planner.addStop(draftToSave.input, draftToSave.connectToPrevious);
      if (!saved) return;
      const created = saved.stops.find((stop) => !itinerary.stops.some((existing) => existing.id === stop.id));
      if (!created) return;
      drafts.discardDraft();
      setPickMode(null);
      setSelection({ type: "stop", id: created.id });
      return;
    }

    if (draftToSave.type === "place") {
      const saved = await planner.addPlace(draftToSave.input);
      if (!saved) return;
      const created = saved.places.find((place) => !itinerary.places.some((existing) => existing.id === place.id));
      if (!created) return;
      drafts.discardDraft();
      setPickMode(null);
      setSelection({ type: "place", id: created.id });
      return;
    }

    const saved = await planner.addLeg(draftToSave.input);
    if (!saved) return;
    const created = saved.legs.find((leg) => !itinerary.legs.some((existing) => existing.id === leg.id));
    if (!created) return;
    drafts.discardDraft();
    setPickMode(null);
    setSelection({ type: "leg", id: created.id });
  };

  const selectedStop = selection?.type === "stop" ? itinerary.stops.find((stop) => stop.id === selection.id) : undefined;
  const selectedLeg = selection?.type === "leg" ? itinerary.legs.find((leg) => leg.id === selection.id) : undefined;
  const selectedPlace = selection?.type === "place" ? itinerary.places.find((place) => place.id === selection.id) : undefined;
  const selectedLegFrom = selectedLeg ? itinerary.stops.find((stop) => stop.id === selectedLeg.fromStopId) : undefined;
  const selectedLegTo = selectedLeg ? itinerary.stops.find((stop) => stop.id === selectedLeg.toStopId) : undefined;
  const closeEditor = () => setSelection(null);
  const isSelected = (item: PlannerSelection | null) => Boolean(item && selection?.type === item.type && selection.id === item.id);
  const previewOnly = isSelected(previewItem);
  const selectSavedItem = (next: PlannerSelection) => {
    if (draft) return;
    setSelection(next);
    setPreviewItem(null);
  };
  const selectTimelineItem = (next: PlannerSelection) => {
    if (draft) return;
    if (isSelected(next)) {
      setPreviewItem(null);
      return;
    }
    setSelection(next);
    setPreviewItem(next);
  };
  const unscopedWarnings = itinerary.warnings.filter((warning) => warning.stopIds.length === 0 && warning.legIds.length === 0);
  const directions = classifyLegDirections(itinerary);
  const tripRange = getTripDateRange(itinerary);
  const tripDates = tripRange
    ? formatTripDateRange(tripRange, i18n.language, itinerary.defaultTimeZoneId, (start, end) => t("travelPlanner:tripDates", { start, end }))
    : null;
  const showSelectedEditor = !draft && !previewOnly;
  const editorOpen = Boolean(draft || (showSelectedEditor && (selectedStop || (selectedLeg && selectedLegFrom && selectedLegTo) || selectedPlace)));
  const editorDrawerTopOffset = `calc(${theme.header.height} + ${theme.spacing(1)} + ${HEADER_MIN_HEIGHT}px + ${theme.spacing(ROW_SPACING)})`;

  const stopsContent = (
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
              canEdit={isOwner}
              disabled={planner.busy || !isOwner || draft?.type === "leg"}
              onSelect={selectSavedItem}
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
                onClick={() => selectSavedItem({ type: "place", id: place.id })}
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

  const detailsPanel = (
    <PlannerPanel testId="planner-details-panel">
      <PanelSection title={t("travelPlanner:stops.title")}>{stopsContent}</PanelSection>
      <PanelSection title={t("travelPlanner:timeline.totalsTitle")}>
        <TravelTimeline itinerary={itinerary} onSelect={selectSavedItem} section="totals" showTitle={false} />
      </PanelSection>
    </PlannerPanel>
  );

  const timelinePanel = (
    <PlannerPanel testId="planner-timeline-panel">
      <PanelSection
        title={t("travelPlanner:timeline.title")}
        action={(
          <FormControlLabel
            control={(
              <Switch
                size="small"
                checked={gapsVisible}
                onChange={(event) => setGapsVisible(event.target.checked)}
                sx={(theme) => ({ "& .MuiSwitch-switchBase": { top: theme.spacing(0.25) } })}
              />
            )}
            label={<Typography variant="caption" sx={{ ml: 0.5 }}>{t("travelPlanner:timeline.showGaps")}</Typography>}
            sx={{ m: 0 }}
          />
        )}
      >
        <TravelTimeline itinerary={itinerary} selection={selection} onSelect={selectTimelineItem} section="timeline" showTitle={false} showGaps={gapsVisible} />
      </PanelSection>
    </PlannerPanel>
  );

  const errorAlert = planner.error && planner.error.kind !== "load" && (
    <Alert
      severity={planner.error.kind === "stopHasLegs" ? "warning" : "error"}
      onClose={planner.dismissError}
      action={isOwner && planner.error.kind === "stopHasLegs" && pendingRemoveStopId.current ? (
        <Button color="inherit" size="small" disabled={planner.busy} onClick={() => void planner.removeStop(pendingRemoveStopId.current!, true)}>
          {t("travelPlanner:errors.removeWithLegs")}
        </Button>
      ) : undefined}
    >
      {t(`travelPlanner:errors.${planner.error.kind}`)}
    </Alert>
  );

  const toolbar = (
    <Grid container spacing={1} sx={{ alignItems: "center" }}>
      {errorAlert && <Grid size={12}>{errorAlert}</Grid>}
      {isOwner && (
        <>
          <Grid size={{ xs: 12, md: 5 }}>
            <GeoSearchBox search={searchGeo} disabled={planner.busy || Boolean(draft)} onSelect={handleSearchSelect} />
          </Grid>
          <Grid size={{ xs: 12, md: 7 }}>
            <Grid container spacing={0.5} sx={{ alignItems: "center" }}>
              <Grid>
                <ToggleButton size="small" value="stop" selected={requestedPickMode === "stop"} aria-label={t("travelPlanner:actions.pickStop")} aria-pressed={requestedPickMode === "stop"} disabled={planner.busy || Boolean(draft)} onChange={() => handlePickModeChange(requestedPickMode === "stop" ? null : "stop")}>
                  <AddLocationAltOutlinedIcon fontSize="small" sx={{ mr: 0.5 }} />{t("travelPlanner:actions.pickStop")}
                </ToggleButton>
              </Grid>
              <Grid>
                <ToggleButton size="small" value="place" selected={requestedPickMode === "place"} aria-label={t("travelPlanner:actions.pickPlace")} aria-pressed={requestedPickMode === "place"} disabled={planner.busy || Boolean(draft)} onChange={() => handlePickModeChange(requestedPickMode === "place" ? null : "place")}>
                  <PlaceIcon fontSize="small" sx={{ mr: 0.5 }} />{t("travelPlanner:actions.pickPlace")}
                </ToggleButton>
              </Grid>
              <Grid>
                <Button size="small" variant={requestedPickMode === "connect" ? "contained" : "outlined"} startIcon={<AltRouteOutlinedIcon />} aria-pressed={requestedPickMode === "connect"} disabled={planner.busy || Boolean(draft) || itinerary.stops.length < 2} onClick={() => handlePickModeChange(requestedPickMode === "connect" ? null : "connect")}>
                  {t("travelPlanner:actions.connectStops")}
                </Button>
              </Grid>
              {pickMode && <Grid size={{ xs: 12, md: "auto" }}><Typography variant="caption" color="text.secondary">{t(pickMode === "connect" ? "travelPlanner:connectHint" : "travelPlanner:pickHint")}</Typography></Grid>}
            </Grid>
          </Grid>
        </>
      )}
      {unscopedWarnings.length > 0 && <Grid size={12}><WarningIndicator warnings={unscopedWarnings} /></Grid>}
    </Grid>
  );

  const toolbarOffset = toolbarSlot.height > 0 ? `${toolbarSlot.height}px + ${theme.spacing(ROW_SPACING)}` : "0px";
  const desktopMapPaneHeight = `max(${DESKTOP_MAP_MIN_HEIGHT}px + ${toolbarOffset}, ${DESKTOP_MAP_SHARE})`;

  const mapPane = (
    <Grid
      container
      size={12}
      data-testid="planner-map-pane"
      sx={{
        display: mapVisible ? undefined : "none",
        minWidth: 0,
        height: isDesktop ? desktopMapPaneHeight : undefined,
        alignContent: "flex-start",
      }}
    >
      {mapVisible && (isOwner || Boolean(errorAlert) || unscopedWarnings.length > 0) && (
        <Grid size={12} ref={toolbarSlot.ref} sx={{ pb: 1 }}>
          <Paper elevation={3} sx={{ p: 1, maxWidth: 920, mx: "auto" }}>{toolbar}</Paper>
        </Grid>
      )}
      <Grid size={12} sx={{ height: isDesktop ? `calc(100% - (${toolbarOffset}))` : MOBILE_MAP_HEIGHT, minWidth: 0, position: "relative" }}>
        <Box sx={{ position: "absolute", inset: 0, borderRadius: 1, overflow: "hidden" }}>
          <PlannerMap
            itinerary={itinerary}
            selection={selection}
            pickMode={pickMode}
            draft={mapDraft}
            connectingFromStopId={connectingFromStopId}
            busy={planner.busy || Boolean(draft)}
            visible={mapVisible}
            onSelect={selectSavedItem}
            onPick={handlePick}
            onConnectStop={handleConnectStop}
          />
        </Box>
      </Grid>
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
        ...touchTargetLayout(theme),
      }}
    >
      <Grid size={12} data-testid="planner-page-header" sx={{ minHeight: { md: HEADER_MIN_HEIGHT }, alignContent: "center" }}>
        <PlannerHeader
          eventTitle={eventTitle}
          tripDates={tripDates}
          distanceKm={Math.round(itinerary.totals.totalDistanceMeters / 1000)}
          transitHours={Math.round(itinerary.totals.transitSeconds / 360) / 10}
          mapVisible={mapVisible}
          onBack={() => navigate("/travel-calendar")}
          onToggleMap={toggleMap}
        />
      </Grid>

      <Grid size={12} sx={{ height: { md: `calc(100% - ${HEADER_MIN_HEIGHT}px - ${theme.spacing(ROW_SPACING)})` }, minHeight: { md: 0 } }}>
        {isDesktop ? (
          <Grid container spacing={1.5} sx={{ height: "100%", minHeight: 0 }}>
            <Grid size={4} sx={{ height: "100%", minWidth: 0 }}>{timelinePanel}</Grid>
            <Grid size={8} container spacing={1.5} sx={{ height: "100%", minHeight: 0, minWidth: 0, alignContent: "flex-start" }}>
              {mapPane}
              <Grid size={12} sx={{ height: mapVisible ? `calc(100% - ${desktopMapPaneHeight} - ${theme.spacing(ROW_SPACING)})` : "100%", minHeight: 0, minWidth: 0 }}>{detailsPanel}</Grid>
            </Grid>
          </Grid>
        ) : (
          <Grid container spacing={1.5}>
            {mapPane}
            <Grid size={12} sx={{ minWidth: 0 }}>{timelinePanel}</Grid>
            <Grid size={12} sx={{ minWidth: 0 }}>{detailsPanel}</Grid>
          </Grid>
        )}
      </Grid>

      <EditorDrawer open={editorOpen} top={{ xs: theme.header.height, md: editorDrawerTopOffset }}>
        {showSelectedEditor && selectedStop && (
          <StopEditor stop={selectedStop} busy={planner.busy} readOnly={!isOwner} onClose={closeEditor}
            onSave={async (stop) => { if (await planner.updateStop(selectedStop.id, stop)) closeEditor(); }} />
        )}
        {showSelectedEditor && selectedLeg && selectedLegFrom && selectedLegTo && (
          <LegEditor key={`edit-${selectedLeg.id}`} mode="edit" leg={selectedLeg} fromStop={selectedLegFrom} toStop={selectedLegTo} warnings={itinerary.warnings} busy={planner.busy} readOnly={!isOwner} onClose={closeEditor}
            onSave={async (leg) => { if (await planner.updateLeg(selectedLeg.id, leg)) closeEditor(); }}
            onRemove={async () => { if (await planner.removeLeg(selectedLeg.id)) closeEditor(); }}
            onComputeRoute={() => void planner.computeLegRoute(selectedLeg.id)} />
        )}
        {showSelectedEditor && selectedPlace && (
          <PlaceEditor place={selectedPlace} stops={itinerary.stops} busy={planner.busy} readOnly={!isOwner} onClose={closeEditor}
            onSave={async (place) => { if (await planner.updatePlace(selectedPlace.id, place)) closeEditor(); }}
            onRemove={async () => { if (await planner.removePlace(selectedPlace.id)) closeEditor(); }} />
        )}
        {draft?.type === "leg" && (
          <LegEditor key="create-leg" mode="create" draft={draft.input} stops={itinerary.stops} fromStop={itinerary.stops.find((stop) => stop.id === draft.input.fromStopId)!} toStop={itinerary.stops.find((stop) => stop.id === draft.input.toStopId)!} busy={planner.busy}
            onClose={discardDraft}
            onDraftChange={(input) => drafts.updateDraft({ type: "leg", input })}
            onSave={(leg) => { const nextDraft = { type: "leg" as const, input: leg }; drafts.updateDraft(nextDraft); void saveDraft(nextDraft); }} />
        )}
        {draft && draft.type !== "leg" && (
          <PlannerDraftEditor key={`draft-${draft.type}`} draft={draft} stops={itinerary.stops} busy={planner.busy} onDraftChange={drafts.updateDraft} onSave={() => void saveDraft()} onDiscard={discardDraft} />
        )}
      </EditorDrawer>
    </Grid>
  );
}
