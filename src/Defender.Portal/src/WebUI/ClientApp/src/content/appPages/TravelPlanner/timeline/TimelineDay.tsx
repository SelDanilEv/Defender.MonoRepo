import { useState } from "react";
import { Accordion, AccordionDetails, AccordionSummary, Box, ButtonBase, Paper, Typography, useTheme } from "@mui/material";
import type { Theme } from "@mui/material";
import Grid from "@mui/material/Grid";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import HotelOutlinedIcon from "@mui/icons-material/HotelOutlined";
import HourglassEmptyIcon from "@mui/icons-material/HourglassEmpty";
import { useTranslation } from "react-i18next";
import { TOUCH_TARGET_SIZE_PX } from "src/components/Buttons/buttonLayouts";
import type { PlannerSelection } from "../selection";
import { TransportModeIcon } from "../TransportModeIcon";
import type { LegDirection } from "../legDirection";
import { getLegDirectionStyle } from "../legDirectionStyle";
import { MutedText } from "../components/MutedText";
import { WarningIndicator } from "../components/WarningIndicator";
import {
  formatTimelineDate,
  formatTimelineTime,
  localDateKey,
  type TimelineEntry,
  type TimelineNowMarker,
} from "./timelineModel";

const TIME_COLUMN_MIN_WIDTH_SPACING = 6;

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
  const date = formatTimelineDate(entry.displayStart, entry.timeZoneId, locale);
  const range = t("travelPlanner:timeline.range", {
    start: endpointLabel(entry.displayStart, entry.startTimeZoneId, locale, entry.dayKey),
    end: endpointLabel(entry.displayEnd, entry.endTimeZoneId, locale, entry.dayKey),
  });
  const continued = entry.isContinuation ? t("travelPlanner:timeline.continued") : null;
  const segmentLabel = entry.segment.kind === "Stay"
    ? t("travelPlanner:timeline.stay")
    : entry.segment.kind === "Travel"
      ? t("travelPlanner:timeline.travel")
      : t("travelPlanner:timeline.gap");

  if (entry.segment.kind === "Stay") {
    return (
      <Grid container spacing={0.5} sx={{ width: "100%", minWidth: 0 }}>
        <Grid size={12}><Typography variant="overline">{segmentLabel}</Typography></Grid>
        <Grid size={12}><MutedText sx={{ overflowWrap: "anywhere" }}>{date} ({entry.timeZoneId})</MutedText></Grid>
        <Grid size={12}>
          <Typography variant="subtitle2" component="span" data-testid="timeline-detail-name" sx={{ overflowWrap: "anywhere" }}>
            {entry.stop?.name ?? t("travelPlanner:timeline.unlinkedStay")}
          </Typography>
          {entry.stop && <MutedText component="span" sx={{ overflowWrap: "anywhere" }}>{" · " + t("travelPlanner:stopKinds." + entry.stop.kind)}</MutedText>}
        </Grid>
        <Grid size={12}><MutedText sx={{ overflowWrap: "anywhere" }}>{range}</MutedText></Grid>
        {continued && <Grid size={12}><MutedText>{continued}</MutedText></Grid>}
      </Grid>
    );
  }

  if (entry.segment.kind === "Travel") {
    const from = entry.originStop?.name ?? t("travelPlanner:timeline.unlinkedStop");
    const to = entry.destinationStop?.name ?? t("travelPlanner:timeline.unlinkedStop");
    return (
      <Grid container spacing={0.5} sx={{ width: "100%", minWidth: 0 }}>
        <Grid size={12}><Typography variant="overline">{segmentLabel}</Typography></Grid>
        <Grid size={12}><MutedText sx={{ overflowWrap: "anywhere" }}>{date} ({entry.timeZoneId})</MutedText></Grid>
        {entry.leg && <Grid size={12}><Typography variant="subtitle2">{t("travelPlanner:modes." + entry.leg.mode)}</Typography></Grid>}
        {entry.leg && <Grid size={12}><Typography variant="body2" sx={{ overflowWrap: "anywhere" }}>{t("travelPlanner:timeline.travelRoute", { from, to })}</Typography></Grid>}
        <Grid size={12}><MutedText sx={{ overflowWrap: "anywhere" }}>{range}</MutedText></Grid>
        {continued && <Grid size={12}><MutedText>{continued}</MutedText></Grid>}
      </Grid>
    );
  }

  return (
    <Grid container spacing={0.5} sx={{ width: "100%", minWidth: 0 }}>
      <Grid size={12}><Typography variant="overline">{segmentLabel}</Typography></Grid>
      <Grid size={12}><MutedText sx={{ overflowWrap: "anywhere" }}>{date} ({entry.timeZoneId})</MutedText></Grid>
      <Grid size={12}><MutedText sx={{ overflowWrap: "anywhere" }}>{range}</MutedText></Grid>
      {continued && <Grid size={12}><MutedText>{continued}</MutedText></Grid>}
    </Grid>
  );
};

export const TimelineEntryNode = ({ entry, direction }: { entry: TimelineEntry; direction: LegDirection }) => {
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

export const TimelineNowNode = () => {
  const theme = useTheme();
  return (
    <Box
      aria-hidden
      sx={{
        width: 14,
        height: 14,
        borderRadius: "50%",
        border: "2px solid " + theme.palette.secondary.main,
        bgcolor: theme.palette.background.paper,
      }}
    />
  );
};

export const TimelineEntryCard = ({ entry, direction, selection, entrySelection, entrySelectionName, onSelect }: TimelineEntryCardProps) => {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const [detailsExpanded, setDetailsExpanded] = useState(false);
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
  const summary = entry.segment.kind === "Stay"
    ? entry.stop?.name ?? t("travelPlanner:timeline.unlinkedStay")
    : entry.segment.kind === "Travel"
      ? t("travelPlanner:timeline.travelRoute", {
          from: entry.originStop?.name ?? t("travelPlanner:timeline.unlinkedStop"),
          to: entry.destinationStop?.name ?? t("travelPlanner:timeline.unlinkedStop"),
        })
      : t("travelPlanner:timeline.gap");
  const duration = t("travelPlanner:timeline.duration", durationOptions(entry));
  const durationLabel = entry.segment.kind === "Stay"
    ? t("travelPlanner:timeline.stayDuration", { duration })
    : duration;
  const startTime = formatTimelineTime(entry.displayStart, entry.timeZoneId, i18n.language);
  const dateLabel = formatTimelineDate(entry.displayStart, entry.timeZoneId, i18n.language);
  const accessibleLabel = entryLabel
    ? [entryLabel, dateLabel, startTime, entry.timeZoneId, durationLabel].join(", ")
    : undefined;
  const detailsId = "travel-entry-details-" + entry.sourceIndex + "-" + entry.displayStart.getTime();
  const rowSummary = (
    <Grid container spacing={1} sx={{ width: "100%", minWidth: 0, alignItems: "baseline" }}>
      <Grid size="auto" sx={{ minWidth: theme.spacing(TIME_COLUMN_MIN_WIDTH_SPACING) }}>
        <Typography variant="caption">{startTime}</Typography>
      </Grid>
      <Grid size="grow" sx={{ minWidth: 0 }}>
        <Grid container spacing={0.25} sx={{ minWidth: 0 }}>
          <Grid size={12}>
            <Typography variant="subtitle2" data-testid="timeline-summary" sx={{ overflowWrap: "anywhere" }}>
              {summary}
            </Typography>
          </Grid>
          <Grid size={12}>
            <Typography variant="caption" color="text.secondary" sx={{ overflowWrap: "anywhere" }}>
              {durationLabel}
            </Typography>
          </Grid>
        </Grid>
      </Grid>
    </Grid>
  );

  return (
    <Paper
      variant="outlined"
      data-direction={entry.leg ? direction : undefined}
      data-testid={"timeline-entry-" + entry.segment.kind.toLowerCase() + "-" + entry.sourceIndex}
      sx={entrySx(entry, theme, selected)}
    >
      <Grid container spacing={0.75} sx={{ minWidth: 0, alignItems: "flex-start" }}>
        <Grid size="grow" sx={{ minWidth: 0 }}>
          {entrySelection && entryLabel
            ? <ButtonBase
                aria-label={accessibleLabel}
                aria-pressed={selected}
                onClick={() => onSelect(entrySelection)}
                sx={{
                  width: "100%",
                  minWidth: 0,
                  textAlign: "left",
                  color: "text.primary",
                  borderRadius: 1,
                  "&.Mui-focusVisible": {
                    outline: "2px solid " + theme.palette.primary.main,
                    outlineOffset: 2,
                  },
                }}
              >
                {rowSummary}
              </ButtonBase>
            : rowSummary}
        </Grid>
        {entry.warnings.length > 0 && <Grid><WarningIndicator warnings={entry.warnings} /></Grid>}
        {entry.segment.kind === "Gap" && <Grid size={12}><Typography variant="caption">{t("travelPlanner:timeline.gapNote")}</Typography></Grid>}
        <Grid size={12}>
          <Accordion
            disableGutters
            elevation={0}
            expanded={detailsExpanded}
            onChange={(_, expanded) => setDetailsExpanded(expanded)}
            slotProps={{ transition: { unmountOnExit: true } }}
            sx={{ bgcolor: theme.palette.background.paper, boxShadow: "none", "&::before": { opacity: 0 } }}
          >
            <AccordionSummary
              id={detailsId + "-header"}
              aria-controls={detailsId}
              expandIcon={<ExpandMoreIcon />}
              sx={{ minHeight: { xs: TOUCH_TARGET_SIZE_PX, sm: 32 }, px: 0, "&.Mui-expanded": { minHeight: { xs: TOUCH_TARGET_SIZE_PX, sm: 32 } }, "& .MuiAccordionSummary-content": { my: 0 }, "& .MuiAccordionSummary-content.Mui-expanded": { my: 0 } }}
            >
              <Typography variant="caption">
                {t(detailsExpanded ? "travelCalendar:budget.hideDetails" : "travelCalendar:budget.showDetails")}
              </Typography>
            </AccordionSummary>
            <AccordionDetails id={detailsId} sx={{ px: 0, pt: 0.5, pb: 0 }}>
              <TimelineEntryDetails entry={entry} locale={i18n.language} />
            </AccordionDetails>
          </Accordion>
        </Grid>
      </Grid>
    </Paper>
  );
};

export const TimelineNow = ({ marker, locale }: { marker: TimelineNowMarker; locale: string }) => {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <Grid
      container
      spacing={1}
      component="section"
      aria-label={t("travelPlanner:timeline.now")}
      data-testid="timeline-now-marker"
      sx={{ minHeight: 40, alignItems: "center", p: 1, borderRadius: 1, bgcolor: "action.hover" }}
    >
      <Grid size="auto" sx={{ minWidth: theme.spacing(TIME_COLUMN_MIN_WIDTH_SPACING) }}>
        <Typography variant="caption" color="secondary">{t("travelPlanner:timeline.now")}</Typography>
      </Grid>
      <Grid size="grow" sx={{ minWidth: 0 }}>
        <Typography variant="caption" data-testid="timeline-now-time" sx={{ overflowWrap: "anywhere" }}>
          {formatTimelineTime(marker.instant, marker.timeZoneId, locale)} ({marker.timeZoneId})
        </Typography>
      </Grid>
    </Grid>
  );
};
