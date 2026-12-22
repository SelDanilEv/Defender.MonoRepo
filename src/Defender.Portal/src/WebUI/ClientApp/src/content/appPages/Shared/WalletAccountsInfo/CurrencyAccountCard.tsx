import type { ReactNode } from "react";
import { Grid, Typography } from "@mui/material";

import CurrencySymbolsMap from "src/consts/CurrencySymbolsMap";
import { formatMinorUnits } from "src/helpers/money";

import { CardCc, CardLogo } from "./styledComponents";

interface CurrencyAccountCardProps {
  currency: string;
  balance: number;
  action?: ReactNode;
}

const CurrencyAccountCard = ({ currency, balance, action }: CurrencyAccountCardProps) => (
  <CardCc>
    <Grid container wrap="nowrap" sx={{ alignItems: "center" }}>
      <Grid>
        <CardLogo>{currency}</CardLogo>
      </Grid>
      <Grid sx={{ ml: "auto", mr: { xs: "1em", sm: "1.25em" } }}>
        <Typography variant="h5" sx={{ fontWeight: "normal", whiteSpace: "nowrap" }}>
          {formatMinorUnits(balance) + CurrencySymbolsMap[currency]}
        </Typography>
      </Grid>
      {action && <Grid sx={{ mr: "1.25em" }}>{action}</Grid>}
    </Grid>
  </CardCc>
);

export default CurrencyAccountCard;
