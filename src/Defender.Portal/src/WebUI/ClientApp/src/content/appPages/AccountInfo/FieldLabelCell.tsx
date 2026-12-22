import type { ReactNode } from "react";
import { Grid } from "@mui/material";

interface FieldLabelCellProps {
  label: ReactNode;
}

const FieldLabelCell = ({ label }: FieldLabelCellProps) => (
  <Grid
    container
    sx={{ alignContent: "center", justifyContent: { xs: "left", sm: "center" } }}
    size={{ xs: 12, sm: 4, md: 3 }}
  >
    <Grid>{label}:</Grid>
  </Grid>
);

export default FieldLabelCell;
