import { ToggleButton } from "@mui/material";
import MapOutlinedIcon from "@mui/icons-material/MapOutlined";
import { useTranslation } from "react-i18next";

export interface MapToggleButtonProps {
  mapVisible: boolean;
  onToggle: () => void;
}

export const MapToggleButton = ({ mapVisible, onToggle }: MapToggleButtonProps) => {
  const { t } = useTranslation();
  const label = t(mapVisible ? "travelPlanner:map.hide" : "travelPlanner:map.show");

  return (
    <ToggleButton
      size="small"
      value="map"
      selected={mapVisible}
      aria-pressed={mapVisible}
      aria-label={label}
      data-testid="map-toggle"
      onChange={onToggle}
      sx={{ px: 1.5, textTransform: "none" }}
    >
      <MapOutlinedIcon fontSize="small" sx={{ mr: 0.75 }} />
      {label}
    </ToggleButton>
  );
};
