import type { ReactNode } from "react";
import { Grid } from "@mui/material";
import { Helmet } from "react-helmet-async";

interface StatusPageLayoutProps {
  title: string;
  offsetTop?: number;
  children: ReactNode;
}

const StatusPageLayout = ({ title, offsetTop = 0, children }: StatusPageLayoutProps) => (
  <>
    <Helmet>
      <title>{title}</title>
    </Helmet>
    <Grid container sx={{ height: "100%", overflow: "auto", alignContent: "center", mt: `${offsetTop}px` }}>
      <Grid size={12} sx={{ textAlign: "center" }}>
        {children}
      </Grid>
    </Grid>
  </>
);

export default StatusPageLayout;
