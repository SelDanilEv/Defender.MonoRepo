import { IconButton, ToggleButton, Tooltip, Typography } from "@mui/material";
import Grid from "@mui/material/Grid";
import AddLocationAltOutlinedIcon from "@mui/icons-material/AddLocationAltOutlined";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import PushPinOutlinedIcon from "@mui/icons-material/PushPinOutlined";
import { useTranslation } from "react-i18next";
import type { PickMode } from "../selection";
import { LegDirectionLegend } from "./LegDirectionLegend";
import { MutedText } from "./MutedText";
import { MapToggleButton } from "./MapToggleButton";

export interface PlannerHeaderProps {
  eventTitle?: string | null;
  tripDates: string | null;
  distanceKm: number;
  transitHours: number;
  mapVisible: boolean;
  pickMode: PickMode;
  onBack: () => void;
  onToggleMap: () => void;
  onPickModeChange: (mode: PickMode) => void;
}

export const PlannerHeader = ({ eventTitle, tripDates, distanceKm, transitHours, mapVisible, pickMode, onBack, onToggleMap, onPickModeChange }: PlannerHeaderProps) => {
  const { t } = useTranslation();
  const togglePick = (mode: Exclude<PickMode, null>) => onPickModeChange(pickMode === mode ? null : mode);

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
      {mapVisible && (
        <>
          <Grid>
            <Tooltip title={t("travelPlanner:actions.pickStop")}>
              <ToggleButton size="small" value="stop" selected={pickMode === "stop"} aria-label={t("travelPlanner:actions.pickStop")} onChange={() => togglePick("stop")}>
                <AddLocationAltOutlinedIcon fontSize="small" />
              </ToggleButton>
            </Tooltip>
          </Grid>
          <Grid>
            <Tooltip title={t("travelPlanner:actions.pickPlace")}>
              <ToggleButton size="small" value="place" selected={pickMode === "place"} aria-label={t("travelPlanner:actions.pickPlace")} onChange={() => togglePick("place")}>
                <PushPinOutlinedIcon fontSize="small" />
              </ToggleButton>
            </Tooltip>
          </Grid>
        </>
      )}
      <Grid><MapToggleButton mapVisible={mapVisible} onToggle={onToggleMap} /></Grid>
    </Grid>
  );
};
