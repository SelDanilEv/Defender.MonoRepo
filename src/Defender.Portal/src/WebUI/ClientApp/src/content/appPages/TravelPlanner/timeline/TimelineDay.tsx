import { Fragment } from "react";
import { Box, Button, Paper, Typography, useTheme } from "@mui/material";
import type { Theme } from "@mui/material";
import Grid from "@mui/material/Grid";
import { useTranslation } from "react-i18next";
import type { PlannerSelection } from "../selection";
import { TransportModeIcon } from "../TransportModeIcon";
import { getTransportModeColor, getTransportModeStyle } from "../transportModeStyle";
import { WarningList } from "../components/WarningList";
import { formatTimelineDate, formatTimelineTime, type TimelineDay as TimelineDayModel, type TimelineEntry, type TimelineNowMarker } from "./timelineModel";

interface TimelineDayProps {
  day: TimelineDayModel;
  nowMarker: TimelineNowMarker | null;
  onSelect: (selection: PlannerSelection) => void;
}

const endpointLabel = (instant: Date, timeZoneId: string, locale: string) =>
  `${formatTimelineDate(instant, timeZoneId, locale)} ${formatTimelineTime(instant, timeZoneId, locale)} (${timeZoneId})`;

const durationOptions = (entry: TimelineEntry) => {
  const totalMinutes = Math.max(0, Math.round((entry.displayEnd.getTime() - entry.displayStart.getTime()) / 60_000));
  return { hours: Math.floor(totalMinutes / 60), minutes: totalMinutes % 60 };
};

const entrySx = (entry: TimelineEntry, theme: Theme) => {
  const base = {
    p: 1,
    borderRadius: 1,
  };
  if (entry.segment.kind === "Gap") {
    return {
      ...base,
      border: `1px dashed ${theme.palette.warning.main}`,
      bgcolor: theme.palette.warning.light,
    };
  }
  if (entry.leg) {
    const modeStyle = getTransportModeStyle(entry.leg.mode);
    return {
      ...base,
      border: `1px solid ${theme.palette.divider}`,
      borderLeft: `${Math.max(2, modeStyle.width)}px ${modeStyle.dashed ? "dashed" : "solid"} ${getTransportModeColor(theme, entry.leg.mode)}`,
    };
  }
  return { ...base, borderColor: theme.palette.divider };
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

const EntryDetails = ({ entry, locale }: { entry: TimelineEntry; locale: string }) => {
  const { t } = useTranslation();
  if (entry.segment.kind === "Stay") {
    return (
      <Grid container spacing={0.5}>
        <Grid size={12}><Typography variant="subtitle2">{entry.stop?.name ?? t("travelPlanner:timeline.unlinkedStay")}</Typography></Grid>
        {entry.stop && <Grid size={12}><Typography variant="caption" color="text.secondary">{t(`travelPlanner:stopKinds.${entry.stop.kind}`)}</Typography></Grid>}
        <Grid size={12}><Typography variant="body2">{t("travelPlanner:timeline.stay")}</Typography></Grid>
        <Grid size={12}><Typography variant="body2">{t("travelPlanner:timeline.stayDuration", {
          duration: t("travelPlanner:timeline.duration", durationOptions(entry)),
        })}</Typography></Grid>
        <Grid size={12}><Typography variant="body2">{t("travelPlanner:timeline.range", {
          start: endpointLabel(entry.displayStart, entry.startTimeZoneId, locale),
          end: endpointLabel(entry.displayEnd, entry.endTimeZoneId, locale),
        })}</Typography></Grid>
        {entry.isContinuation && <Grid size={12}><Typography variant="caption" color="text.secondary">{t("travelPlanner:timeline.continued")}</Typography></Grid>}
      </Grid>
    );
  }

  if (entry.segment.kind === "Travel") {
    const from = entry.originStop?.name ?? t("travelPlanner:timeline.unlinkedStop");
    const to = entry.destinationStop?.name ?? t("travelPlanner:timeline.unlinkedStop");
    return (
      <Grid container spacing={0.5} sx={{ alignItems: "center" }}>
        {entry.leg && <Grid><TransportModeIcon mode={entry.leg.mode} fontSize="small" /></Grid>}
        <Grid size="grow" container spacing={0.5}>
          <Grid size={12}><Typography variant="subtitle2">{entry.leg ? t(`travelPlanner:modes.${entry.leg.mode}`) : t("travelPlanner:timeline.travel")}</Typography></Grid>
          {entry.leg && <Grid size={12}><Typography variant="body2">{t("travelPlanner:timeline.travelRoute", { from, to })}</Typography></Grid>}
          <Grid size={12}><Typography variant="body2">{t("travelPlanner:timeline.range", {
            start: endpointLabel(entry.displayStart, entry.startTimeZoneId, locale),
            end: endpointLabel(entry.displayEnd, entry.endTimeZoneId, locale),
          })}</Typography></Grid>
          {entry.isContinuation && <Grid size={12}><Typography variant="caption" color="text.secondary">{t("travelPlanner:timeline.continued")}</Typography></Grid>}
        </Grid>
      </Grid>
    );
  }

  return (
    <Grid container spacing={0.5}>
      <Grid size={12}><Typography variant="subtitle2">{t("travelPlanner:timeline.gap")}</Typography></Grid>
      <Grid size={12}><Typography variant="body2">{t("travelPlanner:timeline.range", {
        start: endpointLabel(entry.displayStart, entry.startTimeZoneId, locale),
        end: endpointLabel(entry.displayEnd, entry.endTimeZoneId, locale),
      })}</Typography></Grid>
      {entry.isContinuation && <Grid size={12}><Typography variant="caption" color="text.secondary">{t("travelPlanner:timeline.continued")}</Typography></Grid>}
    </Grid>
  );
};

const TimelineEntryRow = ({ entry, locale, onSelect }: {
  entry: TimelineEntry;
  locale: string;
  onSelect: (selection: PlannerSelection) => void;
}) => {
  const { t } = useTranslation();
  const theme = useTheme();
  const content = <EntryDetails entry={entry} locale={locale} />;
  const testId = `timeline-entry-${entry.segment.kind.toLowerCase()}-${entry.sourceIndex}`;
  const selection = entry.selection;

  return (
    <Paper
      variant="outlined"
      data-testid={testId}
      sx={entrySx(entry, theme)}
    >
      {selection
        ? <Button
            fullWidth
            aria-label={selection.type === "stop"
              ? t("travelPlanner:timeline.selectStay", { name: entry.stop?.name ?? t("travelPlanner:timeline.unlinkedStay") })
              : t("travelPlanner:timeline.selectTravel", { name: entry.destinationStop?.name ?? t("travelPlanner:timeline.unlinkedStop") })}
            onClick={() => onSelect(selection)}
            sx={{ color: "text.primary", textAlign: "left", textTransform: "none" }}
          >
            {content}
          </Button>
        : content}
      <Grid container spacing={0.5}>
        {entry.segment.kind === "Gap" && <Grid size={12}><Typography variant="caption">{t("travelPlanner:timeline.gapNote")}</Typography></Grid>}
        {entry.warnings.length > 0 && <Grid size={12}><WarningList warnings={entry.warnings} /></Grid>}
      </Grid>
    </Paper>
  );
};

export const TimelineDay = ({ day, nowMarker, onSelect }: TimelineDayProps) => {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const dayMarker = nowMarker?.dayKey === day.dateKey && nowMarker.timeZoneId === day.timeZoneId ? nowMarker : null;

  return (
    <Grid
      container
      spacing={1}
      component="section"
      aria-label={`${formatTimelineDate(day.dateSourceValue, day.timeZoneId, locale)} (${day.timeZoneId})`}
      data-testid={`timeline-day-${day.dateKey}-${day.timeZoneId.replaceAll("/", "-")}`}
    >
      <Grid size={12}>
        <Typography variant="h6" component="h3">
          {formatTimelineDate(day.dateSourceValue, day.timeZoneId, locale)} ({day.timeZoneId})
        </Typography>
      </Grid>
      {day.entries.map((entry, index) => (
        <Fragment key={`${entry.sourceIndex}-${entry.displayStart.toISOString()}`}>
          {dayMarker && dayMarker.entryIndex === index && (
            <Grid size={12}><TimelineNow marker={dayMarker} locale={locale} /></Grid>
          )}
          <Grid size={12}><TimelineEntryRow entry={entry} locale={locale} onSelect={onSelect} /></Grid>
        </Fragment>
      ))}
      {dayMarker && dayMarker.entryIndex === day.entries.length && (
        <Grid size={12}><TimelineNow marker={dayMarker} locale={locale} /></Grid>
      )}
      {day.entries.length === 0 && !dayMarker && <Grid size={12}><Typography variant="caption" color="text.secondary">{t("travelPlanner:timeline.emptyDay")}</Typography></Grid>}
    </Grid>
  );
};
