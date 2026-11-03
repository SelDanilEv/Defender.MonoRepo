import type { ReactNode } from "react";
import { Paper, Typography } from "@mui/material";
import Grid from "@mui/material/Grid";
import { useTranslation } from "react-i18next";
import type { TimelineTotals as TimelineTotalsModel } from "./timelineModel";

interface TimelineTotalsProps {
  totals: TimelineTotalsModel;
  showTitle?: boolean;
  framed?: boolean;
}

const TotalsFrame = ({ framed, children }: { framed: boolean; children: ReactNode }) =>
  framed ? <Paper variant="outlined" sx={{ p: 1.5 }}>{children}</Paper> : <>{children}</>;

const formatDuration = (seconds: number, translate: (key: string, options: { hours: number; minutes: number }) => string) => {
  const totalMinutes = Math.max(0, Math.round(seconds / 60));
  return translate("travelPlanner:timeline.duration", {
    hours: Math.floor(totalMinutes / 60),
    minutes: totalMinutes % 60,
  });
};

export const TimelineTotals = ({ totals, showTitle = true, framed = true }: TimelineTotalsProps) => {
  const { t, i18n } = useTranslation();
  const formatAmount = (amount: number, currencyCode: string) => new Intl.NumberFormat(i18n.language, {
    style: "currency",
    currency: currencyCode,
    currencyDisplay: "code",
  }).format(amount);

  return (
    <Grid container spacing={1} component="section" aria-label={t("travelPlanner:timeline.totalsTitle")} data-testid="timeline-totals">
      <Grid size={12}>
        <TotalsFrame framed={framed}>
          <Grid container spacing={1}>
            {showTitle && <Grid size={12}><Typography variant="h6" component="h3">{t("travelPlanner:timeline.totalsTitle")}</Typography></Grid>}
            <Grid size={12}><Typography variant="subtitle2">{t("travelPlanner:timeline.cityTitle")}</Typography></Grid>
            {totals.cityRows.length === 0
              ? <Grid size={12}><Typography variant="body2" color="text.secondary">{t("travelPlanner:timeline.noCityTime")}</Typography></Grid>
              : totals.cityRows.map((row) => (
                  <Grid key={row.city} size={12}>
                    <Typography variant="body2">{row.city}: {formatDuration(row.seconds, t)}</Typography>
                  </Grid>
                ))}
            <Grid size={12}><Typography variant="subtitle2">{t("travelPlanner:timeline.stopPlaceTitle")}</Typography></Grid>
            {totals.stopPlaceRows.length === 0
              ? <Grid size={12}><Typography variant="body2" color="text.secondary">{t("travelPlanner:timeline.noStopPlaceTime")}</Typography></Grid>
              : totals.stopPlaceRows.map((row) => (
                  <Grid key={row.stopId} size={12}>
                    <Typography variant="body2">{row.name}: {formatDuration(row.seconds, t)}</Typography>
                  </Grid>
                ))}
            <Grid size={12}><Typography variant="subtitle2">{t("travelPlanner:timeline.transitTitle")}</Typography></Grid>
            <Grid size={12}><Typography variant="body2">{formatDuration(totals.transitSeconds, t)}</Typography></Grid>
            <Grid size={12}><Typography variant="subtitle2">{t("travelPlanner:timeline.costTitle")}</Typography></Grid>
            {totals.costRows.length === 0
              ? <Grid size={12}><Typography variant="body2" color="text.secondary">{t("travelPlanner:timeline.noCosts")}</Typography></Grid>
              : totals.costRows.map((row) => (
                  <Grid key={`${row.mode}-${row.currencyCode}`} size={12}>
                    <Typography variant="body2">
                      {t(`travelPlanner:modes.${row.mode}`)}: {formatAmount(row.amount, row.currencyCode)}
                    </Typography>
                  </Grid>
                ))}
          </Grid>
        </TotalsFrame>
      </Grid>
    </Grid>
  );
};
