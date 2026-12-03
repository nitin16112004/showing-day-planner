import type { Forecast, HourlyWeather, SlotWeather } from "../../src/lib/types";
import { SECONDS_PER_HOUR, torontoDateTime } from "../../src/lib/timezone";

export const idealWeather: SlotWeather = {
  temperature: 20, precipitationProbability: 0, precipitation: 0, snowfall: 0, weatherCode: 0, windGust: 12,
};

export function weeklyForecast(firstDay = "2027-01-08"): Forecast {
  const midnight = torontoDateTime(firstDay, "00:00");
  if (!midnight) throw new RangeError("Invalid fixture date");

  return {
    hours: Array.from({ length: 168 }, (_, hour) => ({
      ...idealWeather,
      time: midnight.getTime() / 1000 + hour * SECONDS_PER_HOUR,
      windSpeed: 7,
    })),
  };
}

export function patchHour(forecast: Forecast, date: string, time: string, patch: Partial<HourlyWeather>) {
  const target = torontoDateTime(date, time);
  if (!target) throw new RangeError("Invalid fixture time");
  const reading = forecast.hours.find(({ time }) => time === target.getTime() / 1000);
  if (!reading) throw new RangeError("Missing fixture hour");
  Object.assign(reading, patch);
}

export function upstreamForecast(firstDay?: string) {
  const { hours } = weeklyForecast(firstDay);
  return {
    timezone: "America/Toronto",
    hourly_units: {
      time: "unixtime", temperature_2m: "°C", precipitation_probability: "%", precipitation: "mm",
      snowfall: "cm", weather_code: "wmo code", wind_speed_10m: "km/h", wind_gusts_10m: "km/h",
    },
    hourly: {
      time: hours.map(({ time }) => time),
      temperature_2m: hours.map(({ temperature }) => temperature),
      precipitation_probability: hours.map(({ precipitationProbability }) => precipitationProbability),
      precipitation: hours.map(({ precipitation }) => precipitation),
      snowfall: hours.map(({ snowfall }) => snowfall),
      weather_code: hours.map(({ weatherCode }) => weatherCode),
      wind_speed_10m: hours.map(({ windSpeed }) => windSpeed),
      wind_gusts_10m: hours.map(({ windGust }) => windGust),
    },
  };
}
