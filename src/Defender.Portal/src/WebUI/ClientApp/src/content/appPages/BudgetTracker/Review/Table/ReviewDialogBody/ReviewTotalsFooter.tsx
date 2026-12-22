import { Box, Grid, Typography } from "@mui/material";
import { ReactNode } from "react";

import useUtils from "src/appUtils";

import CurrencyTotalChips from "../../../CurrencyTotalChips";
import { reviewContentColumnSx } from "./reviewLayout";
import { CurrencyTotal } from "./reviewRows";

interface ReviewTotalsFooterProps {
  totals: CurrencyTotal[];
  children: ReactNode;
}

const ReviewTotalsFooter = ({ totals, children }: ReviewTotalsFooterProps) => {
  const u = useUtils();

  return (
    <Box
      sx={{
        bgcolor: "background.paper",
        py: 1,
        px: 2,
        width: "100%",
        boxSizing: "border-box",
      }}
    >
      <Grid
        container
        spacing={1}
        sx={{ ...reviewContentColumnSx, alignItems: "center" }}
      >
        <Grid size={{ xs: 12, sm: "auto" }}>
          <Typography variant="subtitle1">
            {u.t("budgetTracker:reviews_dialog_totals_label")}
          </Typography>
        </Grid>
        <Grid size={{ xs: 12, sm: "grow" }} sx={{ minWidth: 0, maxWidth: "100%" }}>
          <CurrencyTotalChips totals={totals} sx={{ mr: 0.5, my: 0.25 }} />
        </Grid>
        <Grid size={{ xs: 12, sm: "auto" }}>{children}</Grid>
      </Grid>
    </Box>
  );
};

export default ReviewTotalsFooter;
