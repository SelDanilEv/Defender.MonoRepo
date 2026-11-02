import { Typography } from "@mui/material";
import type { TypographyProps } from "@mui/material";

// The theme sets a fixed light caption color and uppercase; secondary text needs the palette color and normal case.
export const MutedText = ({ sx, ...props }: TypographyProps) => (
  <Typography variant="caption" {...props} sx={[{ color: "text.secondary", textTransform: "none" }, ...(Array.isArray(sx) ? sx : [sx])]} />
);
