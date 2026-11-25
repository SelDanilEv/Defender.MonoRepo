const compareOrdinalIgnoreCase = (left: string, right: string): number => {
  const leftKey = left.toUpperCase();
  const rightKey = right.toUpperCase();
  if (leftKey < rightKey) return -1;
  return leftKey > rightKey ? 1 : 0;
};

export const sortTags = (tags: string[] | undefined): string[] =>
  [...(tags ?? [])].sort(compareOrdinalIgnoreCase);

const isSameTag = (left: string, right: string): boolean =>
  left.toUpperCase() === right.toUpperCase();

export const swapCurrencyTag = (
  tags: string[],
  previousCurrency: string,
  currency: string,
): string[] => {
  const withoutPrevious = tags.filter((tag) => !isSameTag(tag, previousCurrency));
  const hasCurrency = withoutPrevious.some((tag) => isSameTag(tag, currency));
  return sortTags(hasCurrency ? withoutPrevious : [...withoutPrevious, currency]);
};
