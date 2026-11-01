import { Alert } from "@mui/material";
import Grid from "@mui/material/Grid";
import { useTranslation } from "react-i18next";
import type { ItineraryWarning } from "src/api/travelItinerary";

const SEVERITY: Record<ItineraryWarning["severity"], "info" | "warning" | "error"> = {
  Info: "info",
  Warning: "warning",
  Error: "error",
};

export const warningsFor = (warnings: ItineraryWarning[], target: { stopId?: string; legId?: string }) =>
  warnings.filter((warning) =>
    (target.stopId !== undefined && warning.stopIds.includes(target.stopId)) ||
    (target.legId !== undefined && warning.legIds.includes(target.legId)));

export const WarningList = ({ warnings }: { warnings: ItineraryWarning[] }) => {
  const { t } = useTranslation();
  if (warnings.length === 0) return null;
  return (
    <Grid container spacing={0.5} data-testid="warning-list">
      {warnings.map((warning, index) => (
        <Grid key={`${warning.code}-${index}`} size={12}>
          <Alert severity={SEVERITY[warning.severity]} variant="outlined" sx={{ py: 0 }}>
            {t(`travelPlanner:warnings.${warning.code}`, { defaultValue: warning.messageKey })}
          </Alert>
        </Grid>
      ))}
    </Grid>
  );
};
