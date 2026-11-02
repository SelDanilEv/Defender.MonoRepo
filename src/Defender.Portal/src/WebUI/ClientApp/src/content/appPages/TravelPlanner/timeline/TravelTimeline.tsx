import { useEffect, useMemo, useState } from "react";
import { Paper, Typography } from "@mui/material";
import Grid from "@mui/material/Grid";
import { useTranslation } from "react-i18next";
import type { PlannerSelection } from "../selection";
import type { TravelItinerary } from "src/api/travelItinerary";
import { classifyLegDirections } from "../legDirection";
import { TimelineDay } from "./TimelineDay";
import { TimelineTotals } from "./TimelineTotals";
import { buildTimelineModel } from "./timelineModel";

export type TimelineSection = "timeline" | "totals" | "all";

export interface TravelTimelineProps {
  itinerary: TravelItinerary;
  onSelect: (selection: PlannerSelection) => void;
  selection?: PlannerSelection | null;
  section?: TimelineSection;
  showTitle?: boolean;
}

export const TravelTimeline = ({ itinerary, onSelect, selection = null, section = "all", showTitle = true }: TravelTimelineProps) => {
  const { t } = useTranslation();
  const [now, setNow] = useState(() => new Date());
  const model = useMemo(() => buildTimelineModel(itinerary, now), [itinerary, now]);
  const directions = useMemo(() => classifyLegDirections(itinerary), [itinerary]);

  useEffect(() => {
    const interval = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(interval);
  }, []);

  return (
    <Grid container spacing={1.5} data-testid={section === "totals" ? "travel-timeline-totals" : "travel-timeline"}>
      {section !== "totals" && (
        <>
          {showTitle && (
            <Grid size={12}>
              <Typography variant="h6" component="h2">{t("travelPlanner:timeline.title")}</Typography>
            </Grid>
          )}
          {model.days.length === 0
            ? <Grid size={12}><Paper variant="outlined" sx={{ p: 1.5 }}><Typography color="text.secondary">{t("travelPlanner:timeline.empty")}</Typography></Paper></Grid>
            : model.days.map((day) => {
                const nowMarker = model.nowMarker?.dayKey === day.dateKey && model.nowMarker.timeZoneId === day.timeZoneId
                  ? model.nowMarker
                  : null;
                return (
                  <Grid key={`${day.timeZoneId}-${day.dateKey}`} size={12}>
                    <TimelineDay day={day} nowMarker={nowMarker} directions={directions} selection={selection} onSelect={onSelect} />
                  </Grid>
                );
              })}
        </>
      )}
      {section !== "timeline" && (
        <Grid size={12}>
          <TimelineTotals totals={model.totals} showTitle={showTitle} />
        </Grid>
      )}
    </Grid>
  );
};
