import { useState, type ReactNode } from "react";
import { Paper, Tab, Tabs, Typography } from "@mui/material";
import Grid from "@mui/material/Grid";
import { useTranslation } from "react-i18next";

export type PlannerPanelId = "timeline" | "stops" | "totals";

const TAB_ORDER: readonly PlannerPanelId[] = ["timeline", "stops", "totals"];
const COLUMN_ORDER: readonly PlannerPanelId[] = ["stops", "timeline", "totals"];
const PANEL_TITLE_KEYS: Record<PlannerPanelId, string> = {
  timeline: "travelPlanner:timeline.title",
  stops: "travelPlanner:stops.title",
  totals: "travelPlanner:timeline.totalsTitle",
};
const COLUMN_SIZES: Record<PlannerPanelId, number> = { stops: 4, timeline: 5, totals: 3 };

export interface PlannerPanelsProps {
  layout: "tabs" | "columns";
  toolbar?: ReactNode;
  panels: Record<PlannerPanelId, ReactNode>;
}

const scrollingPaperSx = { height: { md: "100%" }, overflowY: { md: "auto" }, boxSizing: "border-box", p: 1.5 } as const;

export const PlannerPanels = ({ layout, toolbar, panels }: PlannerPanelsProps) => {
  const { t } = useTranslation();
  const [activePanel, setActivePanel] = useState<PlannerPanelId>("timeline");

  if (layout === "tabs") {
    return (
      <Paper variant="outlined" sx={scrollingPaperSx} data-testid="planner-panel-scroll">
        <Grid container spacing={1}>
          <Grid size={12} sx={{ position: "sticky", top: 0, zIndex: 2, bgcolor: "background.paper", pb: 0.5 }}>
            <Grid container spacing={1}>
              {toolbar && <Grid size={12}>{toolbar}</Grid>}
              <Grid size={12}>
                <Tabs value={activePanel} variant="fullWidth" onChange={(_, value: PlannerPanelId) => setActivePanel(value)} sx={{ minHeight: 40 }}>
                  {TAB_ORDER.map((id) => <Tab key={id} value={id} label={t(PANEL_TITLE_KEYS[id])} sx={{ minHeight: 40, textTransform: "none" }} />)}
                </Tabs>
              </Grid>
            </Grid>
          </Grid>
          <Grid size={12}>{panels[activePanel]}</Grid>
        </Grid>
      </Paper>
    );
  }

  return (
    <Grid container spacing={1.5} sx={{ height: { md: "100%" } }}>
      {COLUMN_ORDER.map((id) => (
        <Grid key={id} size={{ xs: 12, md: COLUMN_SIZES[id] }} sx={{ height: { md: "100%" }, minWidth: 0 }} data-testid={`planner-column-${id}`}>
          <Paper variant="outlined" sx={scrollingPaperSx}>
            <Grid container spacing={1}>
              {id === "stops" && toolbar && <Grid size={12}>{toolbar}</Grid>}
              <Grid size={12}><Typography variant="subtitle1" component="h2">{t(PANEL_TITLE_KEYS[id])}</Typography></Grid>
              <Grid size={12}>{panels[id]}</Grid>
            </Grid>
          </Paper>
        </Grid>
      ))}
    </Grid>
  );
};
