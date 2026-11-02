import { useEffect, useMemo, useRef, useState } from "react";
import { Accordion, AccordionDetails, AccordionSummary, Box, IconButton, Typography } from "@mui/material";
import Grid from "@mui/material/Grid";
import ArrowBackIosNewIcon from "@mui/icons-material/ArrowBackIosNew";
import ArrowForwardIosIcon from "@mui/icons-material/ArrowForwardIos";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import { useTranslation } from "react-i18next";
import type { PlannerSelection } from "../selection";
import type { TravelItinerary } from "src/api/travelItinerary";
import { classifyLegDirections } from "../legDirection";
import { TimelineEntryCard, TimelineNow } from "./TimelineDay";
import { TimelineTotals } from "./TimelineTotals";
import { buildTimelineModel, type TimelineEntry, type TimelineNowMarker } from "./timelineModel";

export type TimelineSection = "timeline" | "totals" | "all";

export interface TravelTimelineProps {
  itinerary: TravelItinerary;
  onSelect: (selection: PlannerSelection) => void;
  selection?: PlannerSelection | null;
  section?: TimelineSection;
  showTitle?: boolean;
}

const TIMELINE_CARD_MIN_WIDTH_SPACING = 32;

type TimelineRailItem =
  | { kind: "now"; marker: TimelineNowMarker }
  | { kind: "entry"; entry: TimelineEntry; selection: PlannerSelection | null; selectionName: string | null };

const stopAtStartOf = (entry: TimelineEntry) => {
  if (entry.segment.kind === "Stay") return entry.stop;
  if (entry.segment.kind === "Travel") return entry.originStop;
  return null;
};

const stopAtEndOf = (entry: TimelineEntry) => {
  if (entry.segment.kind === "Stay") return entry.stop;
  if (entry.segment.kind === "Travel") return entry.destinationStop;
  return null;
};

const nearestGapStop = (entries: TimelineEntry[], index: number): TimelineEntry["stop"] => {
  const gap = entries[index];
  if (gap.segment.kind !== "Gap") return null;

  const previous = entries.slice(0, index).reverse()
    .map((entry) => ({ entry, stop: stopAtEndOf(entry) }))
    .find((candidate) => candidate.stop);
  const next = entries.slice(index + 1)
    .map((entry) => ({ entry, stop: stopAtStartOf(entry) }))
    .find((candidate) => candidate.stop);
  const previousDistance = previous ? Math.max(0, gap.displayStart.getTime() - previous.entry.displayEnd.getTime()) : Number.POSITIVE_INFINITY;
  const nextDistance = next ? Math.max(0, next.entry.displayStart.getTime() - gap.displayEnd.getTime()) : Number.POSITIVE_INFINITY;
  return previousDistance <= nextDistance ? previous?.stop ?? null : next?.stop ?? null;
};

const selectionForEntry = (entry: TimelineEntry, entries: TimelineEntry[], index: number): PlannerSelection | null => {
  if (entry.selection) return entry.selection;
  const stop = nearestGapStop(entries, index);
  return stop ? { type: "stop", id: stop.id } : null;
};

const selectionNameForEntry = (entry: TimelineEntry, entries: TimelineEntry[], index: number): string | null => {
  if (entry.segment.kind === "Gap") return nearestGapStop(entries, index)?.name ?? null;
  if (entry.selection?.type === "stop") return entry.stop?.name ?? null;
  if (entry.selection?.type === "leg") return entry.destinationStop?.name ?? null;
  return null;
};

const nowInsertionIndex = (entries: TimelineEntry[], instant: Date): number => {
  const timestamp = instant.getTime();
  const activeIndex = entries.findIndex((entry) => entry.displayStart.getTime() <= timestamp && timestamp < entry.displayEnd.getTime());
  if (activeIndex >= 0) return activeIndex;
  const nextIndex = entries.findIndex((entry) => entry.displayStart.getTime() > timestamp);
  return nextIndex >= 0 ? nextIndex : entries.length;
};

export const TravelTimeline = ({ itinerary, onSelect, selection = null, section = "all", showTitle = true }: TravelTimelineProps) => {
  const { t, i18n } = useTranslation();
  const [now, setNow] = useState(() => new Date());
  const railRef = useRef<HTMLDivElement>(null);
  const model = useMemo(() => buildTimelineModel(itinerary, now), [itinerary, now]);
  const directions = useMemo(() => classifyLegDirections(itinerary), [itinerary]);
  const orderedEntries = useMemo(() => model.days
    .flatMap((day) => day.entries)
    .sort((left, right) => left.displayStart.getTime() - right.displayStart.getTime() || left.sourceIndex - right.sourceIndex), [model.days]);
  const items = useMemo(() => {
    const railItems: TimelineRailItem[] = [];
    const marker = model.nowMarker;
    const markerIndex = marker ? nowInsertionIndex(orderedEntries, marker.instant) : -1;

    orderedEntries.forEach((entry, index) => {
      if (marker && markerIndex === index) railItems.push({ kind: "now", marker });
      railItems.push({
        kind: "entry",
        entry,
        selection: selectionForEntry(entry, orderedEntries, index),
        selectionName: selectionNameForEntry(entry, orderedEntries, index),
      });
    });

    if (marker && markerIndex === orderedEntries.length) railItems.push({ kind: "now", marker });
    return railItems;
  }, [model.nowMarker, orderedEntries]);

  useEffect(() => {
    const interval = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(interval);
  }, []);

  const moveRail = (direction: -1 | 1) => {
    const rail = railRef.current;
    if (!rail) return;
    const maxScroll = Math.max(0, rail.scrollWidth - rail.clientWidth);
    rail.scrollLeft = Math.max(0, Math.min(maxScroll, rail.scrollLeft + direction * Math.max(rail.clientWidth, 1)));
  };

  return (
    <Grid container spacing={1.5} data-testid={section === "totals" ? "travel-timeline-totals" : "travel-timeline"}>
      {section !== "totals" && (
        <>
          {showTitle && (
            <Grid size={12}>
              <Typography variant="h6" component="h2">{t("travelPlanner:timeline.title")}</Typography>
            </Grid>
          )}
          {orderedEntries.length === 0
            ? <Grid size={12}><Box sx={{ p: 1.5 }}><Typography color="text.secondary">{t("travelPlanner:timeline.empty")}</Typography></Box></Grid>
            : <>
                {items.length > 1 && (
                  <Grid size={12}>
                    <Grid container spacing={1}>
                      <Grid size="grow" />
                      <Grid>
                        <IconButton aria-label={t("travelPlanner:timeline.scrollLeft")} aria-controls="travel-timeline-rail" onClick={() => moveRail(-1)} size="small">
                          <ArrowBackIosNewIcon fontSize="small" />
                        </IconButton>
                      </Grid>
                      <Grid>
                        <IconButton aria-label={t("travelPlanner:timeline.scrollRight")} aria-controls="travel-timeline-rail" onClick={() => moveRail(1)} size="small">
                          <ArrowForwardIosIcon fontSize="small" />
                        </IconButton>
                      </Grid>
                    </Grid>
                  </Grid>
                )}
                <Grid size={12} sx={{ minWidth: 0 }}>
                  <Box
                    id="travel-timeline-rail"
                    ref={railRef}
                    role="region"
                    aria-label={t("travelPlanner:timeline.title")}
                    tabIndex={0}
                    data-testid="timeline-rail"
                    sx={{
                      width: "100%",
                      minWidth: 0,
                      maxWidth: "100%",
                      overflowX: "auto",
                      overflowY: "hidden",
                      scrollBehavior: "auto",
                      pb: 1,
                    }}
                  >
                    <Grid container spacing={1} wrap="nowrap">
                      {items.map((item, index) => item.kind === "now"
                        ? (
                            <Grid key="timeline-now" size={{ xs: 10, sm: 6, md: 4, lg: 3 }} sx={{ minWidth: (theme) => theme.spacing(TIMELINE_CARD_MIN_WIDTH_SPACING) }}>
                              <TimelineNow marker={item.marker} locale={i18n.language} />
                            </Grid>
                          )
                        : (
                            <Grid key={item.entry.sourceIndex + "-" + item.entry.displayStart.toISOString()} size={{ xs: 10, sm: 6, md: 4, lg: 3 }} sx={{ minWidth: (theme) => theme.spacing(TIMELINE_CARD_MIN_WIDTH_SPACING) }}>
                              <TimelineEntryCard
                                entry={item.entry}
                                direction={item.entry.leg ? directions[item.entry.leg.id] ?? "local" : "local"}
                                selection={selection}
                                entrySelection={item.selection}
                                entrySelectionName={item.selectionName}
                                onSelect={onSelect}
                              />
                            </Grid>
                          ))}
                    </Grid>
                  </Box>
                </Grid>
              </>}
        </>
      )}
      {section !== "timeline" && (
        <Grid size={12}>
          <Accordion slotProps={{ transition: { unmountOnExit: true } }}>
            <AccordionSummary id="travel-totals-header" aria-controls="travel-totals-content" expandIcon={<ExpandMoreIcon />}>
              <Typography variant="subtitle1">{t("travelPlanner:timeline.totalsTitle")}</Typography>
            </AccordionSummary>
            <AccordionDetails id="travel-totals-content">
              <TimelineTotals totals={model.totals} showTitle={false} />
            </AccordionDetails>
          </Accordion>
        </Grid>
      )}
    </Grid>
  );
};
