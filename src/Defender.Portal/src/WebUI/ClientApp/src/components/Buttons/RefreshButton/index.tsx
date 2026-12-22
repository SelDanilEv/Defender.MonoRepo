import CachedIcon from "@mui/icons-material/Cached";

import { compactIconButtonLayout } from "src/components/Buttons/buttonLayouts";
import LockedButton from "src/components/LockedComponents/LockedButton/LockedButton";

export interface RefreshButtonProps {
  "aria-label": string;
  onClick: () => void;
  disabled?: boolean;
}

const RefreshButton = ({ "aria-label": ariaLabel, onClick, disabled }: RefreshButtonProps) => (
  <LockedButton
    aria-label={ariaLabel}
    variant="outlined"
    disabled={disabled}
    sx={compactIconButtonLayout}
    onClick={() => onClick()}
  >
    <CachedIcon />
  </LockedButton>
);

export default RefreshButton;
