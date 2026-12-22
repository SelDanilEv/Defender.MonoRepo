export const formatDate = (value: string | null, locale: string) =>
  value ? new Intl.DateTimeFormat(locale).format(new Date(`${value}T00:00:00`)) : "-";
