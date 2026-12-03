import type { Forecast } from "@/lib/types";

export const TODAY = "2026-07-15";
export const NOW = new Date(`${TODAY}T14:30:00Z`);

export function forecastFixture(precipitationProbability = 0, midnight = `${TODAY}T04:00:00Z`): Forecast {
  const start = Date.parse(midnight) / 1_000;
  return {
    hours: Array.from({ length: 7 * 24 }, (_, index) => ({
      time: start + index * 3_600, temperature: 21, precipitationProbability,
      precipitation: precipitationProbability > 70 ? 2 : 0, snowfall: 0,
      weatherCode: precipitationProbability > 70 ? 61 : 0, windSpeed: 12,
      windGust: precipitationProbability > 70 ? 42 : 18,
    })),
  };
}

export function providerPayload({ hours }: Forecast) {
  return {
    timezone: "America/Toronto",
    hourly: {
      time: hours.map((hour) => hour.time),
      temperature_2m: hours.map((hour) => hour.temperature),
      precipitation_probability: hours.map((hour) => hour.precipitationProbability),
      precipitation: hours.map((hour) => hour.precipitation),
      snowfall: hours.map((hour) => hour.snowfall),
      weather_code: hours.map((hour) => hour.weatherCode),
      wind_speed_10m: hours.map((hour) => hour.windSpeed),
      wind_gusts_10m: hours.map((hour) => hour.windGust),
    },
  };
}
