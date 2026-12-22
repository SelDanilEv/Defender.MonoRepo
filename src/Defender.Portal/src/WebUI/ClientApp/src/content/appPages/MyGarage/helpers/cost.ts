import CurrencySymbolsMap from "src/consts/CurrencySymbolsMap";
import { minorToMajor } from "src/helpers/money";
import type { Currency } from "src/models/myGarage/CarModels";

export const formatMinorCost = (amount: number | null | undefined, currency: Currency | null | undefined): string => {
  if (amount == null || currency == null) return "";
  const symbol = CurrencySymbolsMap[currency] || currency;
  return `${minorToMajor(amount)} ${symbol}`;
};
