import { Divider, Grid } from "@mui/material";

const spacingStyles = {
  none: { pt: 0 },
  top: { pt: "5px" },
  block: { py: 1 },
} as const;

export interface SectionDividerProps {
  spacing?: keyof typeof spacingStyles;
}

const SectionDivider = ({ spacing = "none" }: SectionDividerProps) => (
  <Grid size={12} sx={spacingStyles[spacing]}>
    <Divider />
  </Grid>
);

export default SectionDivider;
