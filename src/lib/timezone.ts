import { DateTime } from "luxon";

export const TORONTO_TIME_ZONE = "America/Toronto";
export const FORECAST_DAYS = 7;
export const SECONDS_PER_HOUR = 3600;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const timePattern = /^\d{2}:\d{2}$/;

export const SLOT_DEFINITIONS = [
  { start: "10:00", end: "12:00" },
  { start: "12:00", end: "14:00" },
  { start: "14:00", end: "16:00" },
  { start: "16:00", end: "18:00" },
] as const;

export type SlotStart = (typeof SLOT_DEFINITIONS)[number]["start"];
export type SlotEnd = (typeof SLOT_DEFINITIONS)[number]["end"];

function parseCalendarDate(date: string) {
  if (!datePattern.test(date)) return null;
  const parsed = DateTime.fromISO(date, { zone: TORONTO_TIME_ZONE });
  return parsed.isValid && parsed.toISODate() === date ? parsed : null;
}

export function torontoDate(now: Date): string {
  const date = DateTime.fromJSDate(now, { zone: TORONTO_TIME_ZONE }).toISODate();
  if (date === null) throw new RangeError("Expected a valid date");
  return date;
}

export function torontoDateTime(date: string, time: string): Date | null {
  if (!datePattern.test(date) || !timePattern.test(time)) return null;
  const local = date + "T" + time;
  const parsed = DateTime.fromISO(local, { zone: TORONTO_TIME_ZONE });
  if (
    !parsed.isValid ||
    parsed.toFormat("yyyy-MM-dd'T'HH:mm") !== local ||
    parsed.getPossibleOffsets().length !== 1
  ) return null;
  return parsed.toJSDate();
}

export function addCalendarDays(date: string, days: number): string {
  const shifted = parseCalendarDate(date)?.plus({ days }).toISODate();
  if (!shifted) throw new RangeError("Expected a valid calendar date");
  return shifted;
}

export function forecastDates(now: Date): string[] {
  const today = torontoDate(now);
  return Array.from({ length: FORECAST_DAYS }, (_, day) => addCalendarDays(today, day));
}

export function inForecastWindow(date: string, now: Date): boolean {
  const today = torontoDate(now);
  const lastDay = addCalendarDays(today, FORECAST_DAYS - 1);
  return date >= today && date <= lastDay && parseCalendarDate(date) !== null;
}

export function formatTorontoDate(date: string): string {
  return parseCalendarDate(date)?.setLocale("en-CA").toFormat("EEE, MMM d") ?? date;
}

export function formatSlotTime(time: string): string {
  const parsed = DateTime.fromFormat(time, "HH:mm", { zone: "UTC", locale: "en-CA" });
  return parsed.isValid ? parsed.toFormat("h:mm a") : time;
}

export function formatTorontoTimestamp(iso: string): string {
  const parsed = DateTime.fromISO(iso, { zone: TORONTO_TIME_ZONE, locale: "en-CA" });
  return parsed.isValid ? parsed.toFormat("MMM d, h:mm a") : "Unavailable";
}
