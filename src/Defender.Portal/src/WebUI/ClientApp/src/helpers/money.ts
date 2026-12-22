export const majorToMinor = (value: string | number): number | null => {
  const parsed = typeof value === "number" ? value : parseMajorInput(value);

  return Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed * 100) : null;
};

export const minorToMajor = (amount: number | null | undefined): string =>
  amount == null || !Number.isFinite(amount) ? "" : (amount / 100).toFixed(2);

export const formatMinorUnits = (amount: number, unit?: string): string => {
  const major = String(amount / 100);

  return unit ? `${major} ${unit}` : major;
};

const parseMajorInput = (value: string): number => {
  const normalized = value.trim().replace(",", ".");

  return normalized ? Number(normalized) : NaN;
};
