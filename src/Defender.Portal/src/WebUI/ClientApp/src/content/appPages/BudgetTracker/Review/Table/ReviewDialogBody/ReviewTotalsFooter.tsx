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
        width: "100%",
        boxSizing: "border-box",
      }}
    >
      <Grid>
        <Typography variant="subtitle1">
          {u.t("budgetTracker:reviews_dialog_totals_label")}
        </Typography>
      </Grid>
      <Grid size="grow">
        {totals.map(({ currency, total }) => (
          <Chip
            key={currency}
            sx={{ mr: 0.5, my: 0.25 }}
            label={`${total / 100} ${CurrencySymbolsMap[currency]}`}
          />
        ))}
      </Grid>
      <Grid>{children}</Grid>
    </Grid>
  );
};

export default ReviewTotalsFooter;
