import type { ReactNode } from "react";
import { Paper, Typography } from "@mui/material";
import Grid from "@mui/material/Grid";

export interface PlannerPanelProps {
  testId?: string;
  children: ReactNode;
}

export interface PanelSectionProps {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}

export const PlannerPanel = ({ testId, children }: PlannerPanelProps) => (
  <Paper variant="outlined" data-testid={testId} sx={{ height: { md: "100%" }, overflowY: { md: "auto" }, boxSizing: "border-box", p: 1.5 }}>
    <Grid container spacing={2}>{children}</Grid>
  </Paper>
);

export const PanelSection = ({ title, action, children }: PanelSectionProps) => (
  <Grid size={12} container spacing={1}>
    <Grid size={12} container spacing={1.5} sx={{ alignItems: "center" }}>
      <Grid><Typography variant="subtitle1" component="h2">{title}</Typography></Grid>
      {action && <Grid>{action}</Grid>}
    </Grid>
    <Grid size={12}>{children}</Grid>
  </Grid>
);
