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
  type TimelineEntry,
  type TimelineNowMarker,
} from "./timelineModel";

interface TimelineEntryCardProps {
  entry: TimelineEntry;
  direction: LegDirection;
  selection: PlannerSelection | null;
  entrySelection: PlannerSelection | null;
  entrySelectionName: string | null;
  onSelect: (selection: PlannerSelection) => void;
}

const endpointLabel = (instant: Date, timeZoneId: string, locale: string, dayKey: string) => {
  const time = formatTimelineTime(instant, timeZoneId, locale) + " (" + timeZoneId + ")";
  return localDateKey(instant.getTime(), timeZoneId) === dayKey
    ? time
    : formatTimelineDate(instant, timeZoneId, locale) + " " + time;
};

const durationOptions = (entry: TimelineEntry) => {
  const totalMinutes = Math.max(0, Math.round((entry.displayEnd.getTime() - entry.displayStart.getTime()) / 60_000));
  return { hours: Math.floor(totalMinutes / 60), minutes: totalMinutes % 60 };
};

const isSelected = (entrySelection: PlannerSelection | null, selection: PlannerSelection | null) =>
  Boolean(selection && entrySelection && entrySelection.type === selection.type && entrySelection.id === selection.id);

const entrySx = (entry: TimelineEntry, theme: Theme, selected: boolean) => {
  const base = { p: 1, borderRadius: 1, borderColor: selected ? theme.palette.primary.main : theme.palette.divider };
  if (entry.segment.kind === "Gap") {
    const borderColor = selected ? theme.palette.primary.main : theme.palette.warning.main;
    return { ...base, border: "1px dashed " + borderColor, bgcolor: theme.palette.warning.light };
  }
  return base;
};

const TimelineEntryDetails = ({ entry, locale }: { entry: TimelineEntry; locale: string }) => {
  const { t } = useTranslation();
  const range = t("travelPlanner:timeline.range", {
    start: endpointLabel(entry.displayStart, entry.startTimeZoneId, locale, entry.dayKey),
    end: endpointLabel(entry.displayEnd, entry.endTimeZoneId, locale, entry.dayKey),
  });
  const continued = entry.isContinuation ? t("travelPlanner:timeline.continued") : null;

  if (entry.segment.kind === "Stay") {
    const stayDuration = t("travelPlanner:timeline.stayDuration", { duration: t("travelPlanner:timeline.duration", durationOptions(entry)) });
    return (
      <Grid container sx={{ width: "100%" }}>
        <Grid size={12}>
          <Typography variant="subtitle2" component="span">{entry.stop?.name ?? t("travelPlanner:timeline.unlinkedStay")}</Typography>
          {entry.stop && <MutedText component="span">{" · " + t("travelPlanner:stopKinds." + entry.stop.kind)}</MutedText>}
        </Grid>
        <Grid size={12}><Typography variant="body2">{stayDuration}</Typography></Grid>
        <Grid size={12}><MutedText sx={{ overflowWrap: "anywhere" }}>{range}</MutedText></Grid>
        {continued && <Grid size={12}><MutedText>{continued}</MutedText></Grid>}
      </Grid>
    );
  }

  if (entry.segment.kind === "Travel") {
    const from = entry.originStop?.name ?? t("travelPlanner:timeline.unlinkedStop");
    const to = entry.destinationStop?.name ?? t("travelPlanner:timeline.unlinkedStop");
    return (
      <Grid container sx={{ width: "100%" }}>
        {entry.leg && <Grid size={12}><Typography variant="subtitle2">{t("travelPlanner:modes." + entry.leg.mode)}</Typography></Grid>}
        {entry.leg && <Grid size={12}><Typography variant="body2">{t("travelPlanner:timeline.travelRoute", { from, to })}</Typography></Grid>}
        <Grid size={12}><MutedText sx={{ overflowWrap: "anywhere" }}>{range}</MutedText></Grid>
        {continued && <Grid size={12}><MutedText>{continued}</MutedText></Grid>}
      </Grid>
    );
  }

  return (
    <Grid container sx={{ width: "100%" }}>
      <Grid size={12}><MutedText sx={{ overflowWrap: "anywhere" }}>{range}</MutedText></Grid>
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
        width: 24,
        height: 24,
        borderRadius: "50%",
        border: "2px solid " + color,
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

export const TimelineEntryCard = ({ entry, direction, selection, entrySelection, entrySelectionName, onSelect }: TimelineEntryCardProps) => {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const date = formatTimelineDate(entry.displayStart, entry.timeZoneId, i18n.language);
  const selected = isSelected(entrySelection, selection);
  const segmentLabel = entry.segment.kind === "Stay"
    ? t("travelPlanner:timeline.stay")
    : entry.segment.kind === "Travel"
      ? t("travelPlanner:timeline.travel")
      : t("travelPlanner:timeline.gap");
  const entryLabel = entrySelection?.type === "stop"
    ? entry.segment.kind === "Gap"
      ? t("travelPlanner:timeline.selectGap", { name: entrySelectionName ?? entrySelection.id })
      : t("travelPlanner:timeline.selectStay", { name: entrySelectionName ?? t("travelPlanner:timeline.unlinkedStay") })
    : entrySelection?.type === "leg"
      ? t("travelPlanner:timeline.selectTravel", { name: entrySelectionName ?? t("travelPlanner:timeline.unlinkedStop") })
      : undefined;
  const details = (
    <Grid container spacing={1}>
      <Grid size={12}>
        <Grid container spacing={1}>
          <Grid><EntryNode entry={entry} direction={direction} /></Grid>
          <Grid size="grow" sx={{ minWidth: 0 }}>
            <MutedText sx={{ overflowWrap: "anywhere" }}>{date} ({entry.timeZoneId})</MutedText>
          </Grid>
        </Grid>
      </Grid>
      <Grid size={12}><Typography variant="overline">{segmentLabel}</Typography></Grid>
      <Grid size={12}><TimelineEntryDetails entry={entry} locale={i18n.language} /></Grid>
    </Grid>
  );

  return (
    <Paper
      variant="outlined"
      data-direction={entry.leg ? direction : undefined}
      data-testid={"timeline-entry-" + entry.segment.kind.toLowerCase() + "-" + entry.sourceIndex}
      sx={entrySx(entry, theme, selected)}
    >
      {entrySelection && entryLabel
        ? <ButtonBase
            aria-label={entryLabel}
            aria-pressed={selected}
            onClick={() => onSelect(entrySelection)}
            sx={{
              width: "100%",
              textAlign: "left",
              color: "text.primary",
              borderRadius: 1,
              "&.Mui-focusVisible": {
                outline: "2px solid " + theme.palette.primary.main,
                outlineOffset: 2,
              },
            }}
          >
            {details}
          </ButtonBase>
        : details}
      {entry.segment.kind === "Gap" && <Typography variant="caption">{t("travelPlanner:timeline.gapNote")}</Typography>}
      {entry.warnings.length > 0 && <WarningList warnings={entry.warnings} />}
    </Paper>
  );
};

export const TimelineNow = ({ marker, locale }: { marker: TimelineNowMarker; locale: string }) => {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <Grid
      container
      spacing={0.5}
      component="section"
      aria-label={t("travelPlanner:timeline.now")}
      data-testid="timeline-now-marker"
      sx={{ minHeight: 120, alignContent: "center", borderLeft: "2px solid " + theme.palette.secondary.main, pl: 1 }}
    >
      <Grid size={12}>
        <Typography variant="caption" color="secondary">{t("travelPlanner:timeline.now")}</Typography>
      </Grid>
      <Grid size={12}>
        <Typography variant="caption" data-testid="timeline-now-time" sx={{ overflowWrap: "anywhere" }}>
          {formatTimelineTime(marker.instant, marker.timeZoneId, locale)} ({marker.timeZoneId})
        </Typography>
      </Grid>
    </Grid>
  );
};
