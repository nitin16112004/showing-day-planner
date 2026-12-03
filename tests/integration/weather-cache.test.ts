import { describe, expect, it, vi } from "vitest";
import { fetchOpenMeteo } from "@/lib/server/open-meteo";
import { createWeatherService, WEATHER_TTL_MS } from "@/lib/server/weather-cache";
import { forecastFixture, NOW, providerPayload } from "./forecast-fixtures";

function cacheRow(age: number, forecast = forecastFixture()) {
  const fetched = NOW.getTime() - age;
  return {
    forecast_data: forecast,
    fetched_at: new Date(fetched).toISOString(),
    expires_at: new Date(fetched + WEATHER_TTL_MS).toISOString(),
  };
}

function createDependencies(row: unknown = null) {
  return {
    read: vi.fn().mockResolvedValue(row),
    write: vi.fn().mockResolvedValue(undefined),
    fetchForecast: vi.fn().mockResolvedValue(forecastFixture()),
    now: () => NOW,
  };
}

describe("persistent weather-cache behavior", () => {
  it("returns a valid fresh cached forecast without calling Open-Meteo", async () => {
    const dependencies = createDependencies(cacheRow(WEATHER_TTL_MS - 1));
    const getForecast = createWeatherService(dependencies);
    expect(await getForecast("toronto")).toMatchObject({ freshness: "fresh" });
    expect(dependencies.read).toHaveBeenCalledWith("toronto");
    expect(dependencies.fetchForecast).not.toHaveBeenCalled();
    expect(dependencies.write).not.toHaveBeenCalled();
  });

  it("refreshes an expired entry at the exact 60-minute mark and stores validated data", async () => {
    const dependencies = createDependencies(cacheRow(WEATHER_TTL_MS));
    expect(await createWeatherService(dependencies)("toronto")).toMatchObject({ freshness: "fresh", fetchedAt: NOW.toISOString() });
    expect(dependencies.fetchForecast).toHaveBeenCalledOnce();
    expect(dependencies.write).toHaveBeenCalledWith("toronto", forecastFixture(), NOW.toISOString());
  });

  it("coalesces concurrent requests for the same city and loads other cities independently", async () => {
    const dependencies = createDependencies();
    const getForecast = createWeatherService(dependencies);
    const first = getForecast("toronto");
    const duplicate = getForecast("toronto", "slot");
    const other = getForecast("milton");
    await Promise.all([first, duplicate, other]);
    expect(dependencies.fetchForecast).toHaveBeenCalledTimes(2);
    expect(dependencies.fetchForecast).toHaveBeenCalledWith("milton");
  });

  it("bounds the real upstream request, serves stale cache after a timeout and preserves the update timestamp", async () => {
    const row = cacheRow(2 * WEATHER_TTL_MS);
    const dependencies = createDependencies(row);
    const stalled: typeof fetch = (_input, init) => new Promise((_, reject) => {
      const signal = init!.signal!;
      signal.addEventListener("abort", () => reject(signal.reason), { once: true });
    });
    dependencies.fetchForecast.mockImplementation(() => fetchOpenMeteo("toronto", stalled, 10));
    await expect(createWeatherService(dependencies)("toronto")).resolves.toMatchObject({
      freshness: "stale", fetchedAt: row.fetched_at,
    });
    expect(dependencies.write).not.toHaveBeenCalled();
  });

  it("rejects malformed upstream responses before replacing a good cached forecast", async () => {
    const dependencies = createDependencies(cacheRow(2 * WEATHER_TTL_MS));
    const malformed = providerPayload(forecastFixture());
    malformed.hourly.snowfall.pop();
    dependencies.fetchForecast.mockImplementation(() => fetchOpenMeteo("toronto", async () => Response.json(malformed)));
    await expect(createWeatherService(dependencies)("toronto")).resolves.toMatchObject({ freshness: "stale" });
    expect(dependencies.write).not.toHaveBeenCalled();
  });

  it.each([429, 500])("returns an application error for upstream HTTP %s on a cache miss", async (status) => {
    const dependencies = createDependencies();
    dependencies.fetchForecast.mockImplementation(() => fetchOpenMeteo("toronto", async () => new Response(null, { status })));
    await expect(createWeatherService(dependencies)("toronto")).rejects.toMatchObject({ status: 503, code: "forecast_unavailable" });
    expect(dependencies.write).not.toHaveBeenCalled();
  });

  it.each([
    ["older than 24 hours", cacheRow(24 * WEATHER_TTL_MS + 1)],
    ["invalid stored data", { ...cacheRow(2 * WEATHER_TTL_MS), forecast_data: { hours: [] } }],
  ])("does not fall back to data %s", async (_description, row) => {
    const dependencies = createDependencies(row);
    dependencies.fetchForecast.mockRejectedValue(new TypeError("network failure"));
    const getForecast = createWeatherService(dependencies);
    await expect(getForecast("toronto", "slot")).rejects.toMatchObject({ code: "forecast_unavailable" });
  });

  it("keeps six overlapping Toronto days available to saved-slot callers after midnight", async () => {
    const row = cacheRow(12 * WEATHER_TTL_MS, forecastFixture(0, "2026-07-14T04:00:00Z"));
    const dependencies = createDependencies(row);
    dependencies.fetchForecast.mockRejectedValue(new TypeError("network failure"));
    const getForecast = createWeatherService(dependencies);

    await Promise.all([
      expect(getForecast("toronto")).rejects.toMatchObject({ code: "forecast_unavailable" }),
      expect(getForecast("toronto", "slot")).resolves.toMatchObject({
        freshness: "stale", fetchedAt: row.fetched_at, forecast: row.forecast_data,
      }),
    ]);
    expect(dependencies.fetchForecast).toHaveBeenCalledOnce();
    expect(dependencies.write).not.toHaveBeenCalled();
  });

  it("continues to serve valid live weather when cache storage is down", async () => {
    const logger = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const dependencies = createDependencies();
      dependencies.read.mockRejectedValue(new Error("database offline"));
      dependencies.write.mockRejectedValue(new Error("database offline"));
      await expect(createWeatherService(dependencies)("toronto")).resolves.toMatchObject({ freshness: "fresh" });
    } finally {
      logger.mockRestore();
    }
  });
});

it("calls the official forecast endpoint with the expected units and UTC timestamps", async () => {
  const fetcher = vi.fn<typeof fetch>().mockResolvedValue(Response.json(providerPayload(forecastFixture())));
  await expect(fetchOpenMeteo("milton", fetcher)).resolves.toEqual(forecastFixture());
  const [requestUrl, options] = fetcher.mock.calls[0];
  expect(requestUrl).toBeInstanceOf(URL);
  const url = requestUrl as URL;
  expect(`${url.origin}${url.pathname}`).toBe("https://api.open-meteo.com/v1/forecast");
  expect(Object.fromEntries(url.searchParams)).toMatchObject({
    latitude: "43.5183", longitude: "-79.8774", forecast_days: "7", timezone: "America/Toronto",
    timeformat: "unixtime", temperature_unit: "celsius", wind_speed_unit: "kmh", precipitation_unit: "mm",
    hourly: "temperature_2m,precipitation_probability,precipitation,snowfall,weather_code,wind_speed_10m,wind_gusts_10m",
  });
  expect(options).toMatchObject({ cache: "no-store", redirect: "error" });
});
