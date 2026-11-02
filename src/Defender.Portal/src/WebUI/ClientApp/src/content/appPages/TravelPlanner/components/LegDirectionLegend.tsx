import { Box, useTheme } from "@mui/material";
import Grid from "@mui/material/Grid";
import { useTranslation } from "react-i18next";
import { LEG_DIRECTIONS } from "../legDirection";
import { getLegDirectionStyle } from "../legDirectionStyle";
import { MutedText } from "./MutedText";

export const LegDirectionLegend = () => {
  const { t } = useTranslation();
  const theme = useTheme();

  return (
    <Grid container spacing={1.5} role="list" aria-label={t("travelPlanner:legend.title")} data-testid="leg-direction-legend" sx={{ alignItems: "center" }}>
      {LEG_DIRECTIONS.map((direction) => {
        const style = getLegDirectionStyle(theme, direction);
        return (
          <Grid key={direction} container spacing={0.75} role="listitem" sx={{ alignItems: "center" }}>
            <Grid>
              <Box
                aria-hidden
                data-testid={`legend-swatch-${direction}`}
                sx={{ width: 24, borderTop: `3px ${style.cssBorderStyle} ${style.color}` }}
              />
            </Grid>
            <Grid><MutedText>{t(`travelPlanner:legend.${direction}`)}</MutedText></Grid>
          </Grid>
        );
      })}
    </Grid>
  );
};
