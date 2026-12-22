import type { ReactNode } from "react";
import { CardHeader, type CardHeaderProps, Typography } from "@mui/material";

export interface TableCardHeaderProps {
  title: ReactNode;
  actions?: ReactNode;
  sx?: CardHeaderProps["sx"];
}

const TableCardHeader = ({ title, actions, sx }: TableCardHeaderProps) => (
  <CardHeader
    action={actions}
    sx={sx}
    slotProps={{ action: { sx: { mr: 0 } } }}
    title={<Typography sx={{ fontSize: "1.7em", fontWeight: "bold" }}>{title}</Typography>}
  />
);

export default TableCardHeader;
