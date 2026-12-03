import "server-only";

import { CITIES, type CityId } from "../cities";
import { TORONTO_TIME_ZONE } from "../timezone";
import { normalizeForecast } from "../weather-normalization";
import type { Forecast } from "../types";

const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";
const HOURLY_FIELDS = [
  "temperature_2m", "precipitation_probability", "precipitation", "snowfall", "weather_code",
  "wind_speed_10m", "wind_gusts_10m",
];

export async function fetchOpenMeteo(cityId: CityId, fetcher: typeof fetch = fetch, timeoutMs = 6_000): Promise<Forecast> {
  const { latitude, longitude } = CITIES[cityId];
  const url = new URL(FORECAST_URL);
  url.search = new URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),
    hourly: HOURLY_FIELDS.join(","),
    timezone: TORONTO_TIME_ZONE,
    forecast_days: "7",
    temperature_unit: "celsius",
    wind_speed_unit: "kmh",
    precipitation_unit: "mm",
    timeformat: "unixtime",
  }).toString();

  const response = await fetcher(url, {
    signal: AbortSignal.timeout(timeoutMs),
    cache: "no-store",
    redirect: "error",
    headers: { Accept: "application/json" },
  });
  if (!response.ok) throw new Error(`Open-Meteo returned ${response.status}.`);
  return normalizeForecast(await response.json());
}
