import { Box, Link, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";

const MAP_CONTROLS_RESERVED_SPACING = 8;

export const MapAttribution = () => {
  const { t } = useTranslation();
  return (
    <Box
      data-testid="map-attribution"
      sx={(theme) => ({
        position: "absolute",
        left: 0,
        bottom: 0,
        maxWidth: `calc(100% - ${theme.spacing(MAP_CONTROLS_RESERVED_SPACING)})`,
        px: 1,
        py: 0.25,
        bgcolor: theme.palette.background.paper,
        opacity: 0.9,
        borderTopRightRadius: theme.shape.borderRadius,
        zIndex: 1,
      })}
    >
      <Typography variant="caption" component="p" sx={{ m: 0 }}>
        <Link href="https://openfreemap.org" target="_blank" rel="noopener noreferrer">OpenFreeMap</Link>
        {" "}
        <Link href="https://openmaptiles.org" target="_blank" rel="noopener noreferrer">© OpenMapTiles</Link>
        {" "}
        <Link href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">Data from OpenStreetMap</Link>
        {" | "}
        <Link href="https://routing.openstreetmap.de/" target="_blank" rel="noopener noreferrer">{t("travelPlanner:attribution.routing")}</Link>
        {" | "}
        <Link href="https://transitous.org/sources/" target="_blank" rel="noopener noreferrer">{t("travelPlanner:attribution.transit")}</Link>
      </Typography>
    </Box>
  );
};
