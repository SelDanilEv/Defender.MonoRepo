import { useEffect, useMemo, useState } from "react";
import { Paper, Typography } from "@mui/material";
import Grid from "@mui/material/Grid";
import { useTranslation } from "react-i18next";
import type { PlannerSelection } from "../selection";
import type { TravelItinerary } from "src/api/travelItinerary";
import { TimelineDay } from "./TimelineDay";
import { TimelineTotals } from "./TimelineTotals";
import { buildTimelineModel } from "./timelineModel";

export interface TravelTimelineProps {
  itinerary: TravelItinerary;
  onSelect: (selection: PlannerSelection) => void;
}

export const TravelTimeline = ({ itinerary, onSelect }: TravelTimelineProps) => {
  const { t } = useTranslation();
  const [now, setNow] = useState(() => new Date());
  const model = useMemo(() => buildTimelineModel(itinerary, now), [itinerary, now]);

  useEffect(() => {
    const interval = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(interval);
  }, []);

  return (
    <Grid container spacing={2} data-testid="travel-timeline">
      <Grid size={12}>
        <Typography variant="h5" component="h2">{t("travelPlanner:timeline.title")}</Typography>
      </Grid>
      <Grid size={{ xs: 12, lg: 8 }} container spacing={2}>
        {model.days.length === 0
          ? <Grid size={12}><Paper variant="outlined" sx={{ p: 1.5 }}><Typography color="text.secondary">{t("travelPlanner:timeline.empty")}</Typography></Paper></Grid>
          : model.days.map((day) => {
              const nowMarker = model.nowMarker?.dayKey === day.dateKey && model.nowMarker.timeZoneId === day.timeZoneId
                ? model.nowMarker
                : null;
              return <Grid key={`${day.timeZoneId}-${day.dateKey}`} size={12}><TimelineDay day={day} nowMarker={nowMarker} onSelect={onSelect} /></Grid>;
            })}
      </Grid>
      <Grid size={{ xs: 12, lg: 4 }}>
        <TimelineTotals totals={model.totals} />
      </Grid>
    </Grid>
  );
};
