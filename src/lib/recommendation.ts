import { forecastDates, SECONDS_PER_HOUR, SLOT_DEFINITIONS, torontoDateTime } from "./timezone";
import type { SlotEnd, SlotStart } from "./timezone";
import type { Forecast, ForecastDay, HourlyWeather, SlotRecommendation, SlotWeather, Suitability, WeatherResponse } from "./types";
import { hourlyWeatherSchema, slotWeatherSchema } from "./weather-normalization";
import { isFog, isInstantWeatherCode, isSevereWeather, mostSevereWeatherCode, weatherDescription } from "./weather-codes";

export const SCORE_RULES = {
  initial: 100,
  severeWeatherMax: 39,
  precipitation: [
    { minimum: 70, penalty: 40, reason: "High chance of precipitation" },
    { minimum: 40, penalty: 25, reason: "Precipitation is possible" },
    { minimum: 20, penalty: 10, reason: "Some chance of precipitation" },
  ],
  temperature: {
    severeColdBelow: 0,
    coolBelow: 10,
    warmAbove: 25,
    severeHeatAbove: 30,
    severePenalty: 25,
    mildPenalty: 10,
  },
  gusts: [
    { minimum: 60, penalty: 35, reason: "Very strong wind gusts" },
    { minimum: 40, penalty: 20, reason: "Strong wind gusts" },
    { minimum: 25, penalty: 10, reason: "Gusty wind" },
  ],
  snowfallPenalty: 25,
  recommendedMinimum: 80,
  cautionMinimum: 60,
} as const;

function temperatureEffect(temperature: number): { penalty: number; reason?: string } {
  const rules = SCORE_RULES.temperature;
  if (temperature < rules.severeColdBelow) {
    return { penalty: rules.severePenalty, reason: "Below-freezing temperatures" };
  }
  if (temperature > rules.severeHeatAbove) {
    return { penalty: rules.severePenalty, reason: "Very hot conditions" };
  }
  if (temperature < rules.coolBelow) {
    return { penalty: rules.mildPenalty, reason: "Cool temperatures" };
  }
  if (temperature > rules.warmAbove) {
    return { penalty: rules.mildPenalty, reason: "Warm temperatures" };
  }
  return { penalty: 0 };
}

function suitabilityFor(score: number): Suitability {
  if (score >= SCORE_RULES.recommendedMinimum) return "recommended";
  if (score >= SCORE_RULES.cautionMinimum) return "caution";
  return "avoid";
}

/** Scores complete weather data only. The result is a planning heuristic. */
export function scoreWeather(
  weather: SlotWeather,
  { fog = false, reducedDaylight = false } = {},
): Pick<SlotRecommendation, "score" | "suitability" | "reason"> | null {
  if (!slotWeatherSchema.safeParse(weather).success) return null;

  const precipitation = SCORE_RULES.precipitation.find(({ minimum }) =>
    weather.precipitationProbability >= minimum);
  const temperature = temperatureEffect(weather.temperature);
  const gusts = SCORE_RULES.gusts.find(({ minimum }) => weather.windGust >= minimum);
  const hasSnow = weather.snowfall > 0;
  const severe = isSevereWeather(weather.weatherCode);

  const total = SCORE_RULES.initial - (precipitation?.penalty ?? 0) - temperature.penalty
    - (gusts?.penalty ?? 0) - (hasSnow ? SCORE_RULES.snowfallPenalty : 0);
  const score = Math.max(0, Math.min(severe ? SCORE_RULES.severeWeatherMax : SCORE_RULES.initial, total));

  const reasons: string[] = [];
  if (severe) reasons.push(weatherDescription(weather.weatherCode) + " is forecast.");
  if (hasSnow) reasons.push("Snowfall may slow visitor travel.");
  if (precipitation) reasons.push(precipitation.reason + ".");
  if (gusts) reasons.push(gusts.reason + " may affect outdoor access.");
  if (temperature.reason) reasons.push(temperature.reason + ".");
  if (fog || isFog(weather.weatherCode)) reasons.push("Fog may reduce visibility.");

  if (!reasons.length) {
    const dry = weather.precipitation === 0 && isInstantWeatherCode(weather.weatherCode);
    reasons.push(dry
      ? "Low chance of precipitation, comfortable temperatures and light wind."
      : weatherDescription(weather.weatherCode) + " is possible, with comfortable temperatures and light wind.");
  }

  if (reducedDaylight) reasons.push("Daylight may fade before this late slot ends.");
  return { score, suitability: suitabilityFor(score), reason: reasons.join(" ") };
}

function indexHours(forecast: Forecast): ReadonlyMap<number, HourlyWeather> {
  return new Map(forecast.hours.map((reading) => [reading.time, reading]));
}

function collectWindow(
  hours: ReadonlyMap<number, HourlyWeather>,
  startsAt: Date,
  durationHours: number,
): HourlyWeather[] | null {
  const start = startsAt.getTime() / 1000;
  const readings: HourlyWeather[] = [];

  for (let offset = 0; offset <= durationHours; offset += 1) {
    const hour = hours.get(start + offset * SECONDS_PER_HOUR);
    if (!hour || !hourlyWeatherSchema.safeParse(hour).success) return null;
    readings.push(hour);
  }

  return readings;
}

function applicableCodes(readings: HourlyWeather[]) {
  // Clouds and fog describe an instant. All other codes describe the preceding hour.
  return readings.filter(({ weatherCode }, index) => isInstantWeatherCode(weatherCode)
    ? index < readings.length - 1
    : index > 0).map(({ weatherCode }) => weatherCode);
}

function intervalWeather(readings: HourlyWeather[]) {
  // A value stamped 12:00 describes the interval 11:00–12:00.
  const intervals = readings.slice(1);
  const codes = applicableCodes(readings);

  return {
    precipitationProbability: Math.max(...intervals.map(({ precipitationProbability }) => precipitationProbability)),
    precipitation: intervals.reduce((sum, { precipitation }) => sum + precipitation, 0),
    snowfall: intervals.reduce((sum, { snowfall }) => sum + snowfall, 0),
    windGust: Math.max(...intervals.map(({ windGust }) => windGust)),
    weatherCode: mostSevereWeatherCode(codes),
    fog: codes.some(isFog),
  };
}

function evaluateSlot(
  hours: ReadonlyMap<number, HourlyWeather>,
  date: string,
  definition: { start: SlotStart; end: SlotEnd },
  startsAt: Date,
): SlotRecommendation | null {
  const readings = collectWindow(hours, startsAt, 2);
  if (!readings) return null;
  const [start, midpoint, end] = readings;
  // Each endpoint contributes half an hour to the two-hour estimate.
  const temperature = start.temperature / 4 + midpoint.temperature / 2 + end.temperature / 4;
  const { fog, ...intervals } = intervalWeather(readings);
  const weather = { temperature, ...intervals };
  const month = Number(date.slice(5, 7));
  const reducedDaylight = definition.start === "16:00" && (month >= 11 || month <= 2);
  const result = scoreWeather(weather, { fog, reducedDaylight });

  return result ? { date, ...definition, weather, ...result } : null;
}

export function recommendSlot(forecast: Forecast, date: string, start: SlotStart): SlotRecommendation | null {
  const definition = SLOT_DEFINITIONS.find((slot) => slot.start === start);
  const startsAt = torontoDateTime(date, start);
  return definition && startsAt ? evaluateSlot(indexHours(forecast), date, definition, startsAt) : null;
}

function compareSlots(a: SlotRecommendation, b: SlotRecommendation) {
  return b.score - a.score || a.date.localeCompare(b.date, "en-CA") || a.start.localeCompare(b.start, "en-CA");
}

export function buildRecommendations(
  forecast: Forecast,
  now: Date,
): Pick<WeatherResponse, "days" | "rankedDays" | "slots" | "bestSlot"> {
  const hours = indexHours(forecast);
  const days: ForecastDay[] = [];
  const slots: SlotRecommendation[] = [];

  for (const date of forecastDates(now)) {
    const daySlots = SLOT_DEFINITIONS.flatMap((definition) => {
      const startsAt = torontoDateTime(date, definition.start);
      if (!startsAt || startsAt.getTime() <= now.getTime()) return [];
      const recommendation = evaluateSlot(hours, date, definition, startsAt);
      return recommendation ? [recommendation] : [];
    }).sort(compareSlots);
    slots.push(...daySlots);

    const startsAt = torontoDateTime(date, "10:00");
    const readings = startsAt && collectWindow(hours, startsAt, 8);
    if (!readings) continue;

    const temperatures = readings.map(({ temperature }) => temperature);
    const { precipitationProbability, snowfall, windGust, weatherCode } = intervalWeather(readings);
    days.push({
      date,
      minTemperature: Math.min(...temperatures),
      maxTemperature: Math.max(...temperatures),
      precipitationProbability,
      snowfall,
      windSpeed: Math.max(...readings.map(({ windSpeed }) => windSpeed)),
      windGust,
      weatherCode,
      bestSlot: daySlots[0] ?? null,
    });
  }

  slots.sort(compareSlots);
  const rankedDays = days.flatMap((day) => day.bestSlot ? [{ day, slot: day.bestSlot }] : [])
    .sort((a, b) => compareSlots(a.slot, b.slot))
    .map(({ day }) => day);

  return { days, rankedDays, slots, bestSlot: slots[0] ?? null };
}
