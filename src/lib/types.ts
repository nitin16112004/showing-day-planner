import type { CityId } from "./cities";
import type { SlotEnd, SlotStart } from "./timezone";

export interface SlotWeather {
  temperature: number;
  precipitationProbability: number;
  precipitation: number;
  snowfall: number;
  weatherCode: number;
  windGust: number;
}

export interface HourlyWeather extends SlotWeather {
  /** UTC Unix epoch seconds for the observation or the end of the interval. */
  time: number;
  windSpeed: number;
}

export interface Forecast {
  hours: HourlyWeather[];
}

export type Suitability = "recommended" | "caution" | "avoid";

export interface SlotRecommendation {
  date: string;
  start: SlotStart;
  end: SlotEnd;
  score: number;
  suitability: Suitability;
  weather: SlotWeather;
  reason: string;
}

export interface ForecastDay {
  date: string;
  minTemperature: number;
  maxTemperature: number;
  precipitationProbability: number;
  windSpeed: number;
  windGust: number;
  snowfall: number;
  weatherCode: number;
  bestSlot: SlotRecommendation | null;
}

export interface WeatherResponse {
  city: CityId;
  days: ForecastDay[];
  rankedDays: ForecastDay[];
  slots: SlotRecommendation[];
  bestSlot: SlotRecommendation | null;
  fetchedAt: string;
  freshness: "fresh" | "stale";
}
