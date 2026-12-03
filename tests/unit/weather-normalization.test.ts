import { describe, expect, it } from "vitest";
import { forecastSchema, hasForecastCoverage, normalizeForecast } from "../../src/lib/weather-normalization";
import { upstreamForecast, weeklyForecast } from "./forecast-fixture";

describe("Open-Meteo forecast normalization", () => {
  it("maps all fields and recognizes heavy thunderstorms", () => {
    const payload = upstreamForecast();
    payload.hourly.weather_code[0] = 97;
    const normalized = normalizeForecast(payload);
    expect(normalized.hours).toHaveLength(168);
    expect(normalized.hours[0]).toEqual({ ...weeklyForecast().hours[0], weatherCode: 97 });
    expect(forecastSchema.safeParse(normalized).success).toBe(true);
  });

  it("rejects missing fields, wrong units and partial arrays", () => {
    const payload = upstreamForecast();
    expect(() => normalizeForecast({ hourly: payload.hourly })).toThrow();
    expect(() => normalizeForecast({ ...payload, hourly: { ...payload.hourly, snowfall: undefined } })).toThrow();
    payload.hourly_units.temperature_2m = "°F";
    expect(() => normalizeForecast(payload)).toThrow();
    payload.hourly_units.temperature_2m = "°C";
    payload.hourly.temperature_2m.pop();
    expect(() => normalizeForecast(payload)).toThrow(/same length/);
  });

  it.each([null, undefined, "20", Infinity, NaN])("rejects invalid temperature %s", (temperature) => {
    const payload = upstreamForecast();
    expect(() => normalizeForecast({
      ...payload,
      hourly: { ...payload.hourly, temperature_2m: [temperature, ...payload.hourly.temperature_2m.slice(1)] },
    })).toThrow();
  });

  it("rejects negative measurements, invalid probabilities and unknown WMO codes", () => {
    const payload = upstreamForecast();
    payload.hourly.wind_speed_10m[2] = -1;
    expect(() => normalizeForecast(payload)).toThrow();
    payload.hourly.wind_speed_10m[2] = 0;
    payload.hourly.precipitation_probability[3] = 101;
    expect(() => normalizeForecast(payload)).toThrow();
    payload.hourly.precipitation_probability[3] = 0;
    payload.hourly.weather_code[4] = 1000;
    expect(() => normalizeForecast(payload)).toThrow(/WMO/);
  });

  it("rejects off-hour, duplicated and discontinuous timestamps", () => {
    const payload = upstreamForecast();
    const original = payload.hourly.time[3];
    payload.hourly.time[3] += 60;
    expect(() => normalizeForecast(payload)).toThrow(/hourly Unix/);
    payload.hourly.time[3] = original - 3600;
    expect(() => normalizeForecast(payload)).toThrow(/consecutive/);
    payload.hourly.time[3] = original + 7200;
    expect(() => normalizeForecast(payload)).toThrow(/consecutive/);
  });

  it.each(["2026-03-05", "2026-10-28", "2026-12-29"])("covers a Toronto showing week starting %s", (date) => {
    expect(hasForecastCoverage(normalizeForecast(upstreamForecast(date)), date)).toBe(true);
  });

  it("detects coverage lost at midnight", () => {
    const forecast = normalizeForecast(upstreamForecast());
    expect(hasForecastCoverage(forecast, "2027-01-08")).toBe(true);
    expect(hasForecastCoverage(forecast, "2027-01-09")).toBe(false);
  });
});
