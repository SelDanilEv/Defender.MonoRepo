import { Box, Typography } from "@mui/material";
import AppTooltip from "src/components/AppTooltip";
import ErrorOutlineIcon from "@mui/icons-material/ErrorOutlineOutlined";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import { useTranslation } from "react-i18next";
import type { ItineraryWarning } from "src/api/travelItinerary";

type Severity = ItineraryWarning["severity"];

const SEVERITY_RANK: Record<Severity, number> = { Info: 0, Warning: 1, Error: 2 };

const SEVERITY_ICON: Record<Severity, typeof WarningAmberIcon> = {
  Info: InfoOutlinedIcon,
  Warning: WarningAmberIcon,
  Error: ErrorOutlineIcon,
};

const SEVERITY_COLOR: Record<Severity, "info" | "warning" | "error"> = {
  Info: "info",
  Warning: "warning",
  Error: "error",
};

export const warningsFor = (warnings: ItineraryWarning[], target: { stopId?: string; legId?: string }) =>
  warnings.filter((warning) =>
    (target.stopId !== undefined && warning.stopIds.includes(target.stopId)) ||
    (target.legId !== undefined && warning.legIds.includes(target.legId)));

const highestSeverity = (warnings: ItineraryWarning[]): Severity =>
  warnings.reduce<Severity>((worst, warning) => SEVERITY_RANK[warning.severity] > SEVERITY_RANK[worst] ? warning.severity : worst, "Info");

export const WarningIndicator = ({ warnings }: { warnings: ItineraryWarning[] }) => {
  const { t } = useTranslation();
  if (warnings.length === 0) return null;
  const severity = highestSeverity(warnings);
  const Icon = SEVERITY_ICON[severity];
  const messages = [...new Set(warnings.map((warning) => t(`travelPlanner:warnings.${warning.code}`, { defaultValue: warning.messageKey })))];
  return (
    <AppTooltip
      title={messages.map((message) => <Typography key={message} variant="caption" component="div">{message}</Typography>)}
    >
      <Box
        component="span"
        role="img"
        tabIndex={0}
        aria-label={messages.join("; ")}
        data-testid="warning-indicator"
        data-severity={severity}
        sx={{ lineHeight: 0, cursor: "help" }}
      >
        <Icon fontSize="small" color={SEVERITY_COLOR[severity]} />
      </Box>
    </AppTooltip>
  );
};
