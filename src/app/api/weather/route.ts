import { citySchema } from "@/lib/cities";
import { buildRecommendations } from "@/lib/recommendation";
import { ApiError, errorResponse, jsonResponse } from "@/lib/server/api";
import { getForecast } from "@/lib/server/weather-cache";
import { torontoDate } from "@/lib/timezone";
import type { WeatherResponse } from "@/lib/types";
import { hasForecastCoverage } from "@/lib/weather-normalization";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function GET(request: Request): Promise<Response> {
  try {
    const cities = new URL(request.url).searchParams.getAll("city");
    const city = citySchema.safeParse(cities[0] ?? "toronto");
    if (cities.length > 1 || !city.success) {
      throw new ApiError(400, "invalid_city", "Choose one of the six supported GTA cities.");
    }

    let data = await getForecast(city.data);
    let now = new Date();
    if (!hasForecastCoverage(data.forecast, torontoDate(now))) {
      // A request can complete across Toronto midnight after the cache checked the previous date.
      data = await getForecast(city.data);
      now = new Date();
      if (!hasForecastCoverage(data.forecast, torontoDate(now))) {
        throw new ApiError(503, "forecast_unavailable", "Weather is updating for the new day. Please try again shortly.");
      }
    }

    const { forecast, fetchedAt, freshness } = data;
    const payload: WeatherResponse = { city: city.data, fetchedAt, freshness, ...buildRecommendations(forecast, now) };
    return jsonResponse(payload);
  } catch (error) {
    return errorResponse(error);
  }
}
