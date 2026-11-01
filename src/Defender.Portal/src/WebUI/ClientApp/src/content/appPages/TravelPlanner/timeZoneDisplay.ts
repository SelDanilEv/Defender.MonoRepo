export const isValidTimeZone = (timeZoneId: string | null | undefined): timeZoneId is string => {
  if (!timeZoneId) return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: timeZoneId });
    return true;
  } catch {
    return false;
  }
};

export const formatInZone = (iso: string | null | undefined, timeZoneId: string | null | undefined, locale: string): string => {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(locale, {
    year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit",
    timeZone: isValidTimeZone(timeZoneId) ? timeZoneId : "UTC",
    timeZoneName: "short",
  }).format(date);
};

const pad = (value: number) => String(value).padStart(2, "0");

export const toLocalInputValue = (iso: string | null | undefined, timeZoneId: string | null | undefined): string => {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: isValidTimeZone(timeZoneId) ? timeZoneId : "UTC",
    year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "00";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
};

const offsetMinutesAt = (instant: Date, timeZoneId: string): number => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timeZoneId,
    year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).formatToParts(instant);
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return Math.round((asUtc - Math.floor(instant.getTime() / 1000) * 1000) / 60000);
};

export const fromLocalInputValue = (value: string, timeZoneId: string | null | undefined): string | null => {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const [, year, month, day, hour, minute] = match.map(Number);
  const wallAsUtc = Date.UTC(year, month - 1, day, hour, minute);
  const zone = isValidTimeZone(timeZoneId) ? timeZoneId : "UTC";
  let offset = offsetMinutesAt(new Date(wallAsUtc), zone);
  offset = offsetMinutesAt(new Date(wallAsUtc - offset * 60000), zone);
  const sign = offset < 0 ? "-" : "+";
  const absolute = Math.abs(offset);
  return `${match[1]}-${match[2]}-${match[3]}T${match[4]}:${match[5]}:00${sign}${pad(Math.floor(absolute / 60))}:${pad(absolute % 60)}`;
};
