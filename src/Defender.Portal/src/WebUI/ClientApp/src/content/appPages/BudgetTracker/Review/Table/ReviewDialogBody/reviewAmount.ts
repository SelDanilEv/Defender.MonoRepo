import { CurrencyAmountMaskRegex } from "src/consts/Regexes";

export const amountToShow = (amount: number | string): string => {
  if (amount === "") return "";
  if (amount === "-") return "-";

  const result = (+amount / 100).toString();

  if (amount.toString().endsWith(".")) {
    return result + ".";
  }

  return result;
};

export const parseAmountInput = (input: string): string | undefined => {
  if (input === "" || input === "-") return input;
  if (input === ".") return "0.";
  if (!CurrencyAmountMaskRegex.test(input)) return undefined;

  const minorUnits = Math.round(+input * 100).toString();
  return input.endsWith(".") ? minorUnits + "." : minorUnits;
};
