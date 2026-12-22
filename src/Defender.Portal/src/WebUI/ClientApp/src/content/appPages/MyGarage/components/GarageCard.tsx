import type { ReactNode } from "react";
import { Card, CardContent } from "@mui/material";

const GarageCard = ({ children }: { children: ReactNode }) => (
  <Card>
    <CardContent sx={{ p: 0, "&:last-child": { pb: 0 } }}>{children}</CardContent>
  </Card>
);

export default GarageCard;
