import "server-only";

import { z } from "zod";
import type { CityId } from "../cities";
import { torontoDate } from "../timezone";
import type { Forecast } from "../types";
import { forecastSchema, hasForecastCoverage } from "../weather-normalization";
import { ApiError } from "./api";
import { fetchOpenMeteo } from "./open-meteo";
import { databaseError, getSupabase } from "./supabase";

export const WEATHER_TTL_MS = 60 * 60 * 1_000;
export const MAX_STALE_MS = 24 * WEATHER_TTL_MS;

export interface WeatherData {
  forecast: Forecast;
  fetchedAt: string;
  freshness: "fresh" | "stale";
}

export type ForecastCoverage = "week" | "slot";

const cacheRowSchema = z.object({
  forecast_data: forecastSchema,
  fetched_at: z.iso.datetime({ offset: true }),
  expires_at: z.iso.datetime({ offset: true }),
});

interface CacheDependencies {
  read(city: CityId): Promise<unknown>;
  write(city: CityId, forecast: Forecast, fetchedAt: string): Promise<void>;
  fetchForecast(city: CityId): Promise<Forecast>;
  now(): Date;
}

function usableCache(record: unknown, now: Date): WeatherData | null {
  const parsed = cacheRowSchema.safeParse(record);
  if (!parsed.success) return null;

  const { forecast_data: forecast, expires_at: expiresAt, fetched_at: fetchedAt } = parsed.data;
  const fetched = Date.parse(fetchedAt);
  const expires = Date.parse(expiresAt);
  const age = now.getTime() - fetched;
  if (expires !== fetched + WEATHER_TTL_MS || age < 0 || age > MAX_STALE_MS) return null;

  return { forecast, fetchedAt, freshness: now.getTime() < expires ? "fresh" : "stale" };
}

export function createWeatherService(dependencies: CacheDependencies) {
  const inFlight = new Map<CityId, Promise<WeatherData>>();

  async function load(city: CityId): Promise<WeatherData> {
    const row = await dependencies.read(city).catch(() => null);
    const now = dependencies.now();
    const cached = usableCache(row, now);
    if (cached?.freshness === "fresh" && hasForecastCoverage(cached.forecast, torontoDate(now))) return cached;

    try {
      const forecast = forecastSchema.parse(await dependencies.fetchForecast(city));
      const now = dependencies.now();
      if (!hasForecastCoverage(forecast, torontoDate(now))) throw new Error("Forecast does not cover all showing times.");

      const fetchedAt = now.toISOString();
      await dependencies.write(city, forecast, fetchedAt).catch(() => {
        console.error("Validated weather could not be persisted to the cache.");
      });
      return { forecast, fetchedAt, freshness: "fresh" };
    } catch {
      const fallback = usableCache(row, dependencies.now());
      if (fallback) return { ...fallback, freshness: "stale" };
      throw forecastUnavailable();
    }
  }

  return async function getForecast(city: CityId, coverage: ForecastCoverage = "week"): Promise<WeatherData> {
    let pending = inFlight.get(city);
    if (!pending) {
      pending = load(city).finally(() => inFlight.delete(city));
      inFlight.set(city, pending);
    }

    const data = await pending;
    // Saved-showing callers validate the exact interval after retrieving this timeline.
    if (coverage === "week" && data.freshness === "stale" && !hasForecastCoverage(data.forecast, torontoDate(dependencies.now()))) {
      throw forecastUnavailable();
    }
    return data;
  };
}

function forecastUnavailable(): ApiError {
  return new ApiError(503, "forecast_unavailable", "Weather is temporarily unavailable. Please try again shortly.");
}

export const getForecast = createWeatherService({
  async read(city) {
    const { data, error } = await getSupabase().from("weather_cache")
      .select("forecast_data,fetched_at,expires_at").eq("city_id", city).maybeSingle();
    if (error) throw databaseError("read weather cache");
    return data;
  },
  async write(city, forecast, fetchedAt) {
    const { error } = await getSupabase().rpc("write_showing_weather_cache", {
      p_city_id: city, p_forecast: forecast, p_fetched_at: fetchedAt,
    });
    if (error) throw databaseError("write weather cache");
  },
  fetchForecast: fetchOpenMeteo,
  now: () => new Date(),
});
