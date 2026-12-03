import { Settings } from "luxon";
import { describe, expect, it } from "vitest";
import {
  addCalendarDays, forecastDates, formatSlotTime, formatTorontoDate, formatTorontoTimestamp, inForecastWindow,
  torontoDate, torontoDateTime,
} from "../../src/lib/timezone";

describe("Toronto dates and times", () => {
  it("uses Toronto time for a user in India", () => {
    const defaultZone = Settings.defaultZone;
    try {
      Settings.defaultZone = "Asia/Kolkata";
      const indiaNewYear = new Date("2027-01-01T02:00:00+05:30");
      expect(torontoDate(indiaNewYear)).toBe("2026-12-31");
      expect(torontoDateTime("2026-12-31", "10:00")?.toISOString()).toBe("2026-12-31T15:00:00.000Z");
      expect(formatTorontoTimestamp("2026-12-31T15:00:00Z")).toMatch(/^Dec 31, 10:00/i);
    } finally {
      Settings.defaultZone = defaultZone;
    }
  });

  it("changes the local date at Toronto midnight with both offsets", () => {
    expect(torontoDate(new Date("2026-03-08T04:59:59Z"))).toBe("2026-03-07");
    expect(torontoDate(new Date("2026-03-08T05:00:00Z"))).toBe("2026-03-08");
    expect(torontoDate(new Date("2026-03-09T03:59:59Z"))).toBe("2026-03-08");
    expect(torontoDate(new Date("2026-03-09T04:00:00Z"))).toBe("2026-03-09");
  });

  it("schedules daytime slots with the real offset during both DST transitions", () => {
    expect(torontoDateTime("2026-03-07", "10:00")?.toISOString()).toBe("2026-03-07T15:00:00.000Z");
    expect(torontoDateTime("2026-03-08", "10:00")?.toISOString()).toBe("2026-03-08T14:00:00.000Z");
    expect(torontoDateTime("2026-10-31", "10:00")?.toISOString()).toBe("2026-10-31T14:00:00.000Z");
    expect(torontoDateTime("2026-11-01", "10:00")?.toISOString()).toBe("2026-11-01T15:00:00.000Z");
  });

  it("rejects nonexistent, ambiguous and invalid wall-clock values", () => {
    expect(torontoDateTime("2026-03-08", "02:30")).toBeNull();
    expect(torontoDateTime("2026-11-01", "01:30")).toBeNull();
    expect(torontoDateTime("2026-02-30", "10:00")).toBeNull();
    expect(torontoDateTime("2026-03-01", "24:00")).toBeNull();
    expect(torontoDateTime("2026-03-01", "10:00Z")).toBeNull();
    expect(() => addCalendarDays("2026-02-30", 1)).toThrow(RangeError);
    expect(() => torontoDate(new Date(NaN))).toThrow(RangeError);
  });

  it("covers seven calendar dates across the year boundary", () => {
    const now = new Date("2026-12-30T04:30:00Z");
    expect(forecastDates(now)).toEqual([
      "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03", "2027-01-04",
    ]);
    expect(inForecastWindow("2027-01-04", now)).toBe(true);
    expect(inForecastWindow("2027-01-05", now)).toBe(false);
    expect(inForecastWindow("2026-12-28", now)).toBe(false);
    expect(inForecastWindow("2026-12-32", now)).toBe(false);
    expect(addCalendarDays("2028-02-28", 1)).toBe("2028-02-29");
  });

  it("formats dates and times for Canadian readers", () => {
    expect(formatTorontoDate("2027-01-01")).toMatch(/^Fri, Jan 1$/);
    expect(formatSlotTime("16:00")).toMatch(/^4:00/i);
    expect(formatSlotTime("bad")).toBe("bad");
    expect(formatTorontoTimestamp("bad")).toBe("Unavailable");
  });
});
