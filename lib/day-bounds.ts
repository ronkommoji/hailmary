import { endOfDay, format, startOfDay } from "date-fns";
import { fromZonedTime, toZonedTime } from "date-fns-tz";

/** UTC instants for [start, end) of the calendar day in `timeZone`. */
export function getDayBoundsUtc(timeZone: string, date: Date = new Date()) {
  const zoned = toZonedTime(date, timeZone);
  const dayStartLocal = startOfDay(zoned);
  const dayEndLocal = endOfDay(zoned);
  const startUtc = fromZonedTime(dayStartLocal, timeZone);
  const endUtc = fromZonedTime(dayEndLocal, timeZone);
  return { startUtc, endUtc };
}

export function getLocalDateKey(timeZone: string, date: Date = new Date()) {
  return format(toZonedTime(date, timeZone), "yyyy-MM-dd");
}

export function getLocalHour(timeZone: string, date: Date = new Date()) {
  return toZonedTime(date, timeZone).getHours();
}
