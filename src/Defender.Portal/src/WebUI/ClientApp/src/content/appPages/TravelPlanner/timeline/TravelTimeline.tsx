import { useEffect, useMemo, useState } from "react";
import { Accordion, AccordionDetails, AccordionSummary, Box, Typography, useTheme } from "@mui/material";
import Grid from "@mui/material/Grid";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import { useTranslation } from "react-i18next";
import type { PlannerSelection } from "../selection";
import type { TravelItinerary } from "src/api/travelItinerary";
import { classifyLegDirections } from "../legDirection";
import { TimelineEntryCard, TimelineEntryNode, TimelineNow, TimelineNowNode } from "./TimelineDay";
import { TimelineTotals } from "./TimelineTotals";
import { buildTimelineModel, formatTimelineDate, type TimelineEntry, type TimelineNowMarker } from "./timelineModel";

export type TimelineSection = "timeline" | "totals" | "all";

export interface TravelTimelineProps {
  itinerary: TravelItinerary;
  onSelect: (selection: PlannerSelection) => void;
  selection?: PlannerSelection | null;
  section?: TimelineSection;
  showTitle?: boolean;
  showGaps?: boolean;
}

type TimelineItem =
  | { kind: "now"; marker: TimelineNowMarker }
  | { kind: "entry"; entry: TimelineEntry; selection: PlannerSelection | null; selectionName: string | null };

interface TimelineDayGroup {
  dateKey: string;
  timeZoneId: string;
  labelInstant: Date;
  items: TimelineItem[];
}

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

export const TravelTimeline = ({ itinerary, onSelect, selection = null, section = "all", showTitle = true, showGaps = true }: TravelTimelineProps) => {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const [now, setNow] = useState(() => new Date());
  const model = useMemo(() => buildTimelineModel(itinerary, now), [itinerary, now]);
  const directions = useMemo(() => classifyLegDirections(itinerary), [itinerary]);
  const orderedEntries = useMemo(() => model.days
    .flatMap((day) => day.entries)
    .sort((left, right) => left.displayStart.getTime() - right.displayStart.getTime() || left.sourceIndex - right.sourceIndex), [model.days]);
  const dayGroups = useMemo(() => {
    const items: TimelineItem[] = [];
    const marker = model.nowMarker;
    const markerIndex = marker ? nowInsertionIndex(orderedEntries, marker.instant) : -1;

    orderedEntries.forEach((entry, index) => {
      if (marker && markerIndex === index) items.push({ kind: "now", marker });
      if (!showGaps && entry.segment.kind === "Gap") return;
      items.push({
        kind: "entry",
        entry,
        selection: selectionForEntry(entry, orderedEntries, index),
        selectionName: selectionNameForEntry(entry, orderedEntries, index),
      });
    });

    if (marker && markerIndex === orderedEntries.length) items.push({ kind: "now", marker });

    return items.reduce<TimelineDayGroup[]>((groups, item) => {
      const dateKey = item.kind === "now" ? item.marker.dayKey : item.entry.dayKey;
      const timeZoneId = item.kind === "now" ? item.marker.timeZoneId : item.entry.timeZoneId;
      const labelInstant = item.kind === "now" ? item.marker.instant : item.entry.displayStart;
      const previousGroup = groups[groups.length - 1];
      if (previousGroup?.dateKey === dateKey && previousGroup.timeZoneId === timeZoneId) {
        previousGroup.items.push(item);
      } else {
        groups.push({ dateKey, timeZoneId, labelInstant, items: [item] });
      }
      return groups;
    }, []);
  }, [model.nowMarker, orderedEntries, showGaps]);

  useEffect(() => {
    const interval = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(interval);
  }, []);

  return (
    <Grid
      container
      spacing={1.5}
      component={section === "totals" ? "div" : "section"}
      aria-label={section === "totals" ? undefined : t("travelPlanner:timeline.title")}
      data-testid={section === "totals" ? "travel-timeline-totals" : "travel-timeline"}
    >
      {section !== "totals" && (
        <>
          {showTitle && (
            <Grid size={12}>
              <Typography variant="h6" component="h2">{t("travelPlanner:timeline.title")}</Typography>
            </Grid>
          )}
          {orderedEntries.length === 0
            ? <Grid size={12}><Box sx={{ p: 1.5 }}><Typography color="text.secondary">{t("travelPlanner:timeline.empty")}</Typography></Box></Grid>
            : dayGroups.map((day, groupIndex) => {
                const label = formatTimelineDate(day.labelInstant, day.timeZoneId, i18n.language);
                const groupKey = day.timeZoneId + "-" + day.dateKey + "-" + groupIndex;
                return (
                  <Grid
                    key={groupKey}
                    container
                    spacing={1}
                    size={12}
                    component="section"
                    aria-label={label + " (" + day.timeZoneId + ")"}
                    data-testid="timeline-day-group"
                    data-date-key={day.dateKey}
                    data-time-zone-id={day.timeZoneId}
                    sx={{ minWidth: 0 }}
                  >
                    <Grid size={12}>
                      <Grid container spacing={0.5} sx={{ alignItems: "baseline", minWidth: 0 }}>
                        <Grid>
                          <Typography variant="subtitle2" component="h3">{label}</Typography>
                        </Grid>
                        <Grid size="grow" sx={{ minWidth: 0 }}>
                          <Typography variant="caption" color="text.secondary" sx={{ overflowWrap: "anywhere" }}>
                            {day.timeZoneId}
                          </Typography>
                        </Grid>
                      </Grid>
                    </Grid>
                    <Grid size={12} sx={{ position: "relative", minWidth: 0, pl: 4 }}>
                      <Box
                        aria-hidden
                        sx={{
                          position: "absolute",
                          left: theme.spacing(1.5),
                          top: theme.spacing(3),
                          bottom: theme.spacing(1.5),
                          borderLeft: "2px solid " + theme.palette.divider,
                        }}
                      />
                      <Grid container spacing={1} sx={{ minWidth: 0 }}>
                        {day.items.map((item) => (
                          <Grid
                            key={item.kind === "now" ? "now" : item.entry.sourceIndex + "-" + item.entry.displayStart.toISOString()}
                            size={12}
                            sx={{ position: "relative", minWidth: 0 }}
                          >
                            <Box
                              aria-hidden
                              sx={{ position: "absolute", left: theme.spacing(-4), top: theme.spacing(1.5), zIndex: 1 }}
                            >
                              {item.kind === "now"
                                ? <TimelineNowNode />
                                : <TimelineEntryNode entry={item.entry} direction={item.entry.leg ? directions[item.entry.leg.id] ?? "local" : "local"} />}
                            </Box>
                            {item.kind === "now"
                              ? <TimelineNow marker={item.marker} locale={i18n.language} />
                              : <TimelineEntryCard
                                  entry={item.entry}
                                  direction={item.entry.leg ? directions[item.entry.leg.id] ?? "local" : "local"}
                                  selection={selection}
                                  entrySelection={item.selection}
                                  entrySelectionName={item.selectionName}
                                  onSelect={onSelect}
                                />}
                          </Grid>
                        ))}
                      </Grid>
                    </Grid>
                  </Grid>
                );
              })}
        </>
      )}
      {section === "totals" && (
        <Grid size={12}><TimelineTotals totals={model.totals} showTitle={false} framed={false} /></Grid>
      )}
      {section === "all" && (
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
