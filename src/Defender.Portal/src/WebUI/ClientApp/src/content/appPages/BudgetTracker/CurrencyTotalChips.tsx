import { Chip, type ChipProps } from "@mui/material";

import CurrencySymbolsMap from "src/consts/CurrencySymbolsMap";
import { formatMinorUnits } from "src/helpers/money";

import type { CurrencyTotal } from "./Review/Table/ReviewDialogBody/reviewRows";

interface CurrencyTotalChipsProps {
  totals: CurrencyTotal[];
  sx: ChipProps["sx"];
}

const CurrencyTotalChips = ({ totals, sx }: CurrencyTotalChipsProps) => (
  <>
    {totals.map(({ currency, total }) => (
      <Chip key={currency} sx={sx} label={formatMinorUnits(total, CurrencySymbolsMap[currency])} />
    ))}
  </>
);

export default CurrencyTotalChips;
