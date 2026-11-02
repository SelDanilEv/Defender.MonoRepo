import { Fragment } from "react";
import { Box, ButtonBase, Paper, Typography, useTheme } from "@mui/material";
import type { Theme } from "@mui/material";
import Grid from "@mui/material/Grid";
import HotelOutlinedIcon from "@mui/icons-material/HotelOutlined";
import HourglassEmptyIcon from "@mui/icons-material/HourglassEmpty";
import { useTranslation } from "react-i18next";
import type { PlannerSelection } from "../selection";
import { TransportModeIcon } from "../TransportModeIcon";
import type { LegDirection } from "../legDirection";
import { getLegDirectionStyle } from "../legDirectionStyle";
import { MutedText } from "../components/MutedText";
import { WarningList } from "../components/WarningList";
import {
  formatTimelineDate,
  formatTimelineTime,
  localDateKey,
  type TimelineDay as TimelineDayModel,
  type TimelineEntry,
  type TimelineNowMarker,
} from "./timelineModel";

interface TimelineDayProps {
  day: TimelineDayModel;
  nowMarker: TimelineNowMarker | null;
  directions: Record<string, LegDirection>;
  selection: PlannerSelection | null;
  onSelect: (selection: PlannerSelection) => void;
}

const TIME_COLUMN_WIDTH = 48;
const RAIL_WIDTH = 28;
const NODE_SIZE = 24;

const endpointLabel = (instant: Date, timeZoneId: string, locale: string, dayKey: string) => {
  const time = `${formatTimelineTime(instant, timeZoneId, locale)} (${timeZoneId})`;
  return localDateKey(instant.getTime(), timeZoneId) === dayKey
    ? time
    : `${formatTimelineDate(instant, timeZoneId, locale)} ${time}`;
};

const durationOptions = (entry: TimelineEntry) => {
  const totalMinutes = Math.max(0, Math.round((entry.displayEnd.getTime() - entry.displayStart.getTime()) / 60_000));
  return { hours: Math.floor(totalMinutes / 60), minutes: totalMinutes % 60 };
};

const isSelected = (entry: TimelineEntry, selection: PlannerSelection | null) =>
  Boolean(selection && entry.selection && entry.selection.type === selection.type && entry.selection.id === selection.id);

const entrySx = (entry: TimelineEntry, theme: Theme, selected: boolean) => {
  const base = { p: 1, borderRadius: 1, borderColor: selected ? theme.palette.primary.main : theme.palette.divider };
  if (entry.segment.kind === "Gap") {
    return { ...base, border: `1px dashed ${theme.palette.warning.main}`, bgcolor: theme.palette.warning.light };
  }
  return base;
};

const railLineSx = (entry: TimelineEntry, theme: Theme, directions: Record<string, LegDirection>) => {
  if (!entry.leg) return { borderLeft: `2px solid ${theme.palette.divider}` };
  const style = getLegDirectionStyle(theme, directions[entry.leg.id] ?? "local");
  return { borderLeft: `3px ${style.cssBorderStyle} ${style.color}` };
};

const TimelineNow = ({ marker, locale }: { marker: TimelineNowMarker; locale: string }) => {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <Grid container spacing={1} sx={{ alignItems: "center" }} data-testid="timeline-now-marker" aria-label={t("travelPlanner:timeline.now")}>
      <Grid>
        <Typography variant="caption" color="secondary">{t("travelPlanner:timeline.now")}</Typography>
      </Grid>
      <Grid size="grow">
        <Box aria-hidden sx={{ height: 1, bgcolor: theme.palette.secondary.main }} />
      </Grid>
      <Grid>
        <Typography variant="caption" data-testid="timeline-now-time">
          {formatTimelineTime(marker.instant, marker.timeZoneId, locale)} ({marker.timeZoneId})
        </Typography>
      </Grid>
    </Grid>
  );
};

const EntryDetails = ({ entry, dayKey, locale }: { entry: TimelineEntry; dayKey: string; locale: string }) => {
  const { t } = useTranslation();
  const range = t("travelPlanner:timeline.range", {
    start: endpointLabel(entry.displayStart, entry.startTimeZoneId, locale, dayKey),
    end: endpointLabel(entry.displayEnd, entry.endTimeZoneId, locale, dayKey),
  });
  const continued = entry.isContinuation ? t("travelPlanner:timeline.continued") : null;

  if (entry.segment.kind === "Stay") {
    const stayDuration = t("travelPlanner:timeline.stayDuration", { duration: t("travelPlanner:timeline.duration", durationOptions(entry)) });
    return (
      <Grid container sx={{ width: "100%" }}>
        <Grid size={12}>
          <Typography variant="subtitle2" component="span">{entry.stop?.name ?? t("travelPlanner:timeline.unlinkedStay")}</Typography>
          {entry.stop && <MutedText component="span">{` · ${t(`travelPlanner:stopKinds.${entry.stop.kind}`)}`}</MutedText>}
        </Grid>
        <Grid size={12}><Typography variant="body2">{stayDuration}</Typography></Grid>
        <Grid size={12}><MutedText>{range}</MutedText></Grid>
        {continued && <Grid size={12}><MutedText>{continued}</MutedText></Grid>}
      </Grid>
    );
  }

  if (entry.segment.kind === "Travel") {
    const from = entry.originStop?.name ?? t("travelPlanner:timeline.unlinkedStop");
    const to = entry.destinationStop?.name ?? t("travelPlanner:timeline.unlinkedStop");
    return (
      <Grid container sx={{ width: "100%" }}>
        <Grid size={12}>
          <Typography variant="subtitle2">{entry.leg ? t(`travelPlanner:modes.${entry.leg.mode}`) : t("travelPlanner:timeline.travel")}</Typography>
        </Grid>
        {entry.leg && <Grid size={12}><Typography variant="body2">{t("travelPlanner:timeline.travelRoute", { from, to })}</Typography></Grid>}
        <Grid size={12}><MutedText>{range}</MutedText></Grid>
        {continued && <Grid size={12}><MutedText>{continued}</MutedText></Grid>}
      </Grid>
    );
  }

  return (
    <Grid container sx={{ width: "100%" }}>
      <Grid size={12}><Typography variant="subtitle2">{t("travelPlanner:timeline.gap")}</Typography></Grid>
      <Grid size={12}><MutedText>{range}</MutedText></Grid>
      {continued && <Grid size={12}><MutedText>{continued}</MutedText></Grid>}
    </Grid>
  );
};

const EntryNode = ({ entry, direction }: { entry: TimelineEntry; direction: LegDirection }) => {
  const theme = useTheme();
  const color = entry.leg ? getLegDirectionStyle(theme, direction).color : theme.palette.text.secondary;
  return (
    <Box
      aria-hidden
      sx={{
        position: "relative",
        zIndex: 1,
        width: NODE_SIZE,
        height: NODE_SIZE,
        borderRadius: "50%",
        border: `2px solid ${color}`,
        bgcolor: theme.palette.background.paper,
        color,
        textAlign: "center",
        lineHeight: 0,
        pt: "3px",
      }}
    >
      {entry.leg
        ? <TransportModeIcon mode={entry.leg.mode} sx={{ fontSize: 14 }} />
        : entry.segment.kind === "Gap"
          ? <HourglassEmptyIcon sx={{ fontSize: 14 }} />
          : <HotelOutlinedIcon sx={{ fontSize: 14 }} />}
    </Box>
  );
};

const TimelineEntryRow = ({ entry, day, locale, directions, selection, onSelect }: {
  entry: TimelineEntry;
  day: TimelineDayModel;
  locale: string;
  directions: Record<string, LegDirection>;
  selection: PlannerSelection | null;
  onSelect: (selection: PlannerSelection) => void;
}) => {
  const { t } = useTranslation();
  const theme = useTheme();
  const direction = entry.leg ? directions[entry.leg.id] ?? "local" : "local";
  const entrySelection = entry.selection;
  const content = <EntryDetails entry={entry} dayKey={day.dateKey} locale={locale} />;

  return (
    <Grid container spacing={1} wrap="nowrap">
      <Grid sx={{ width: TIME_COLUMN_WIDTH, textAlign: "right", pt: 0.5 }}>
        <MutedText>{formatTimelineTime(entry.displayStart, entry.startTimeZoneId, locale)}</MutedText>
      </Grid>
      <Grid sx={{ width: RAIL_WIDTH, position: "relative", pt: 0.25 }}>
        <Box aria-hidden sx={{ position: "absolute", top: 0, bottom: -8, left: NODE_SIZE / 2 + 1, ...railLineSx(entry, theme, directions) }} />
        <EntryNode entry={entry} direction={direction} />
      </Grid>
      <Grid size="grow" sx={{ minWidth: 0, pb: 1 }}>
        <Paper variant="outlined" data-direction={entry.leg ? direction : undefined} data-testid={`timeline-entry-${entry.segment.kind.toLowerCase()}-${entry.sourceIndex}`} sx={entrySx(entry, theme, isSelected(entry, selection))}>
          {entrySelection
            ? <ButtonBase
                aria-label={entrySelection.type === "stop"
                  ? t("travelPlanner:timeline.selectStay", { name: entry.stop?.name ?? t("travelPlanner:timeline.unlinkedStay") })
                  : t("travelPlanner:timeline.selectTravel", { name: entry.destinationStop?.name ?? t("travelPlanner:timeline.unlinkedStop") })}
                onClick={() => onSelect(entrySelection)}
                sx={{ width: "100%", textAlign: "left", color: "text.primary" }}
              >
                {content}
              </ButtonBase>
            : content}
          {entry.segment.kind === "Gap" && <Typography variant="caption">{t("travelPlanner:timeline.gapNote")}</Typography>}
          {entry.warnings.length > 0 && <WarningList warnings={entry.warnings} />}
        </Paper>
      </Grid>
    </Grid>
  );
};

export const TimelineDay = ({ day, nowMarker, directions, selection, onSelect }: TimelineDayProps) => {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const dayMarker = nowMarker?.dayKey === day.dateKey && nowMarker.timeZoneId === day.timeZoneId ? nowMarker : null;

  return (
    <Grid
      container
      spacing={0.5}
      component="section"
      aria-label={`${formatTimelineDate(day.dateSourceValue, day.timeZoneId, locale)} (${day.timeZoneId})`}
      data-testid={`timeline-day-${day.dateKey}-${day.timeZoneId.replaceAll("/", "-")}`}
    >
      <Grid size={12}>
        <Typography variant="subtitle2" component="h3" color="text.secondary">
          {formatTimelineDate(day.dateSourceValue, day.timeZoneId, locale)} ({day.timeZoneId})
        </Typography>
      </Grid>
      {day.entries.map((entry, index) => (
        <Fragment key={`${entry.sourceIndex}-${entry.displayStart.toISOString()}`}>
          {dayMarker && dayMarker.entryIndex === index && (
            <Grid size={12}><TimelineNow marker={dayMarker} locale={locale} /></Grid>
          )}
          <Grid size={12}>
            <TimelineEntryRow entry={entry} day={day} locale={locale} directions={directions} selection={selection} onSelect={onSelect} />
          </Grid>
        </Fragment>
      ))}
      {dayMarker && dayMarker.entryIndex === day.entries.length && (
        <Grid size={12}><TimelineNow marker={dayMarker} locale={locale} /></Grid>
      )}
      {day.entries.length === 0 && !dayMarker && <Grid size={12}><Typography variant="caption" color="text.secondary">{t("travelPlanner:timeline.emptyDay")}</Typography></Grid>}
    </Grid>
  );
};
