import { IconButton, Typography } from "@mui/material";
import Grid from "@mui/material/Grid";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import { useTranslation } from "react-i18next";
import { LegDirectionLegend } from "./LegDirectionLegend";
import { MutedText } from "./MutedText";
import { MapToggleButton } from "./MapToggleButton";

export interface PlannerHeaderProps {
  eventTitle?: string | null;
  tripDates: string | null;
  distanceKm: number;
  transitHours: number;
  mapVisible: boolean;
  onBack: () => void;
  onToggleMap: () => void;
}

export const PlannerHeader = ({ eventTitle, tripDates, distanceKm, transitHours, mapVisible, onBack, onToggleMap }: PlannerHeaderProps) => {
  const { t } = useTranslation();

  return (
    <Grid container spacing={1.5} sx={{ alignItems: "center" }} data-testid="planner-header">
      <Grid>
        <IconButton size="small" aria-label={t("travelPlanner:actions.back")} onClick={onBack}><ArrowBackIcon /></IconButton>
      </Grid>
      <Grid container size="grow" spacing={0.25} sx={{ minWidth: { xs: 180, md: 0 } }}>
        {eventTitle && <Grid size={12}><MutedText component="p" noWrap sx={{ m: 0, lineHeight: 1.2 }}>{t("travelPlanner:title")}</MutedText></Grid>}
        <Grid size={12}><Typography variant="h6" component="h1" noWrap sx={{ m: 0 }}>{eventTitle || t("travelPlanner:title")}</Typography></Grid>
        <Grid size={12}>
          <MutedText component="p" noWrap sx={{ m: 0 }}>
            {[tripDates, t("travelPlanner:totals", { distance: distanceKm, hours: transitHours })].filter(Boolean).join(" · ")}
          </MutedText>
        </Grid>
      </Grid>
      <Grid size={{ xs: 12, md: "auto" }} sx={{ order: { xs: 1, md: 0 } }}><LegDirectionLegend /></Grid>
      <Grid><MapToggleButton mapVisible={mapVisible} onToggle={onToggleMap} /></Grid>
    </Grid>
  );
};
