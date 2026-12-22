import type { ReactNode } from "react";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import { Button, Grid, Typography } from "@mui/material";

import { actionButtonLayout } from "src/components/Buttons/buttonLayouts";

export interface PageHeaderProps {
  title: ReactNode;
  subtitle?: ReactNode;
  back?: { label: string; onClick: () => void; disabled?: boolean };
  actions?: ReactNode;
  align?: "start" | "center";
  headingLevel?: 1 | 2 | 3 | 4 | 5 | 6;
}

const PageHeader = ({ title, subtitle, back, actions, align = "start", headingLevel = 1 }: PageHeaderProps) => {
  const centred = align === "center";

  return (
    <Grid container spacing={2} sx={{ alignItems: "center", mb: centred ? 2.5 : 3 }}>
      {back && (
        <Grid size={{ xs: 12, sm: "auto" }} sx={{ minWidth: 0 }}>
          <Button
            startIcon={<ArrowBackIcon />}
            onClick={back.onClick}
            disabled={back.disabled}
            sx={{ ...actionButtonLayout, maxWidth: "100%", whiteSpace: "normal", overflowWrap: "anywhere", textAlign: "left" }}
          >
            {back.label}
          </Button>
        </Grid>
      )}
      <Grid size={{ xs: 12, sm: "grow" }} sx={{ minWidth: 0, textAlign: centred ? "center" : undefined }}>
        <Typography component={`h${headingLevel}`} variant="h4" sx={{ overflowWrap: "anywhere", mb: centred ? 1 : 0 }}>
          {title}
        </Typography>
        {subtitle && (
          <Typography
            variant={centred ? "body2" : "body1"}
            sx={{ color: "text.secondary", ...(centred && { maxWidth: 560, mx: "auto" }) }}
          >
            {subtitle}
          </Typography>
        )}
      </Grid>
      {actions && <Grid size={{ xs: 12, sm: "auto" }}>{actions}</Grid>}
    </Grid>
  );
};

export default PageHeader;
