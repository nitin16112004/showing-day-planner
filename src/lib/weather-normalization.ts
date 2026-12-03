import { z } from "zod";
import { addCalendarDays, FORECAST_DAYS, SECONDS_PER_HOUR, torontoDateTime, TORONTO_TIME_ZONE } from "./timezone";
import type { Forecast } from "./types";
import { isWeatherCode } from "./weather-codes";

const temperature = z.number();
const probability = z.number().min(0).max(100);
const nonnegative = z.number().nonnegative();
const weatherCode = z.number().int().refine(isWeatherCode, "Unknown WMO weather code");
const epochHour = z.number().int().nonnegative().max(253402300799).refine(
  (time) => time % SECONDS_PER_HOUR === 0,
  "Expected an hourly Unix timestamp",
);

export const slotWeatherSchema = z.object({
  temperature,
  precipitationProbability: probability,
  precipitation: nonnegative,
  snowfall: nonnegative,
  weatherCode,
  windGust: nonnegative,
});

export const hourlyWeatherSchema = slotWeatherSchema.extend({
  time: epochHour,
  windSpeed: nonnegative,
});

// A seven-day provider timeline can have an extra or missing DST hour.
const nominalHours = FORECAST_DAYS * 24;

export const forecastSchema = z.object({
  hours: z.array(hourlyWeatherSchema).min(nominalHours - 1).max(nominalHours + 1).refine(
    (hours) => hours.every(({ time }, index) =>
      index === 0 || time === hours[index - 1].time + SECONDS_PER_HOUR),
    "Expected consecutive UTC forecast hours",
  ),
});

const upstreamSchema = z.object({
  timezone: z.literal(TORONTO_TIME_ZONE),
  hourly_units: z.object({
    time: z.literal("unixtime"),
    temperature_2m: z.literal("°C"),
    precipitation_probability: z.literal("%"),
    precipitation: z.literal("mm"),
    snowfall: z.literal("cm"),
    weather_code: z.literal("wmo code"),
    wind_speed_10m: z.literal("km/h"),
    wind_gusts_10m: z.literal("km/h"),
  }).optional(),
  hourly: z.object({
    time: z.array(epochHour).min(nominalHours - 1).max(nominalHours + 1),
    temperature_2m: z.array(temperature),
    precipitation_probability: z.array(probability),
    precipitation: z.array(nonnegative),
    snowfall: z.array(nonnegative),
    weather_code: z.array(weatherCode),
    wind_speed_10m: z.array(nonnegative),
    wind_gusts_10m: z.array(nonnegative),
  }).refine(
    (hourly) => Object.values(hourly).every((values) => values.length === hourly.time.length),
    "Forecast arrays must have the same length",
  ),
});

export function normalizeForecast(raw: unknown): Forecast {
  const { hourly } = upstreamSchema.parse(raw);
  return forecastSchema.parse({
    hours: hourly.time.map((time, index) => ({
      time,
      temperature: hourly.temperature_2m[index],
      precipitationProbability: hourly.precipitation_probability[index],
      precipitation: hourly.precipitation[index],
      snowfall: hourly.snowfall[index],
      weatherCode: hourly.weather_code[index],
      windSpeed: hourly.wind_speed_10m[index],
      windGust: hourly.wind_gusts_10m[index],
    })),
  });
}

export function hasForecastCoverage(forecast: Forecast, today: string): boolean {
  const times = new Set(forecast.hours.map(({ time }) => time));

  for (let dayOffset = 0; dayOffset < FORECAST_DAYS; dayOffset += 1) {
    const date = addCalendarDays(today, dayOffset);
    const start = torontoDateTime(date, "10:00");
    if (!start) return false;

    for (let hour = 0; hour <= 8; hour += 1) {
      if (!times.has(start.getTime() / 1000 + hour * SECONDS_PER_HOUR)) return false;
    }
  }

  return true;
}
