import type { ReactNode } from "react";
import { Grid } from "@mui/material";

export interface DetailRowProps {
  label: string;
  value: ReactNode;
}

const DetailRow = ({ label, value }: DetailRowProps) => (
  <>
    <Grid size={{ xs: 6, sm: 5 }}>{label}:</Grid>
    <Grid size={{ xs: 6, sm: 7 }}>{value}</Grid>
  </>
);

export default DetailRow;
