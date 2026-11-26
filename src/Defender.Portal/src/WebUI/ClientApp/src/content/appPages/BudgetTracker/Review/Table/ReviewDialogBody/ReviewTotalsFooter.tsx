import { Chip, Grid, Typography } from "@mui/material";
import { ReactNode } from "react";

import useUtils from "src/appUtils";
import CurrencySymbolsMap from "src/consts/CurrencySymbolsMap";

import { CurrencyTotal } from "./reviewRows";

interface ReviewTotalsFooterProps {
  totals: CurrencyTotal[];
  children: ReactNode;
}

const ReviewTotalsFooter = ({ totals, children }: ReviewTotalsFooterProps) => {
  const u = useUtils();

  return (
    <Grid
      container
      spacing={1}
      sx={{
        bgcolor: "background.paper",
        py: 1,
        px: 2,
        width: "100%",
        boxSizing: "border-box",
      }}
    >
      <Grid size={{ xs: 12, sm: "auto" }}>
        <Typography variant="subtitle1">
          {u.t("budgetTracker:reviews_dialog_totals_label")}
        </Typography>
      </Grid>
      <Grid size={{ xs: 12, sm: "grow" }} sx={{ minWidth: 0, maxWidth: "100%" }}>
        {totals.map(({ currency, total }) => (
          <Chip
            key={currency}
            sx={{ mr: 0.5, my: 0.25 }}
            label={`${total / 100} ${CurrencySymbolsMap[currency]}`}
          />
        ))}
      </Grid>
      <Grid size={{ xs: 12, sm: "auto" }}>{children}</Grid>
    </Grid>
  );
};

export default ReviewTotalsFooter;
