import type { Theme } from "@mui/material/styles";

export const compactIconButtonLayout = {
  width: 30,
  height: 30,
  minWidth: 30,
  p: 0,
  "& .MuiSvgIcon-root": {
    fontSize: 20,
  },
  "&:focus-visible": {
    outline: "2px solid",
    outlineColor: "primary.main",
    outlineOffset: 2,
  },
};

export const TOUCH_TARGET_SIZE_PX = 40;

const TOUCH_TARGET_SELECTORS = [
  "& .MuiButton-root",
  "& .MuiIconButton-root",
  "& .MuiToggleButton-root",
  "& .MuiTab-root",
  "& .MuiChip-clickable",
  "& .MuiAccordionSummary-root",
].join(", ");

export const touchTargetLayout = (theme: Theme) => ({
  [theme.breakpoints.down("sm")]: {
    [TOUCH_TARGET_SELECTORS]: {
      minWidth: TOUCH_TARGET_SIZE_PX,
      minHeight: TOUCH_TARGET_SIZE_PX,
    },
  },
});

export const actionButtonLayout = { minHeight: 44 };
