import { describe, expect, it } from "vitest";
import { buildRecommendations, recommendSlot, scoreWeather } from "../../src/lib/recommendation";
import { idealWeather, patchHour, weeklyForecast } from "./forecast-fixture";

const date = "2027-01-08";
const beforeSlots = new Date(date + "T14:59:59Z");

describe("showing suitability rules", () => {
  it("recommends ideal dry, temperate, calm weather", () => {
    expect(scoreWeather(idealWeather)).toEqual({
      score: 100,
      suitability: "recommended",
      reason: "Low chance of precipitation, comfortable temperatures and light wind.",
    });
  });

  it.each([[19.9, 100], [20, 90], [39.9, 90], [40, 75], [69.9, 75], [70, 60], [100, 60]])(
    "scores %s percent precipitation probability as %s", (precipitationProbability, score) => {
      expect(scoreWeather({ ...idealWeather, precipitationProbability })?.score).toBe(score);
    },
  );

  it.each([[-0.1, 75], [0, 90], [9.9, 90], [10, 100], [25, 100], [25.1, 90], [30, 90], [30.1, 75]])(
    "scores %s °C as %s", (temperature, score) => {
      expect(scoreWeather({ ...idealWeather, temperature })?.score).toBe(score);
    },
  );

  it.each([[24.9, 100], [25, 90], [39.9, 90], [40, 80], [59.9, 80], [60, 65]])(
    "scores %s km/h gusts as %s", (windGust, score) => {
      expect(scoreWeather({ ...idealWeather, windGust })?.score).toBe(score);
    },
  );

  it("penalizes any snowfall and explains travel impacts", () => {
    expect(scoreWeather({ ...idealWeather, snowfall: 0.01 })).toMatchObject({ score: 75, suitability: "caution" });
    expect(scoreWeather({ ...idealWeather, snowfall: 2 })?.reason).toContain("Snowfall");
  });

  it.each([56, 57, 65, 66, 67, 75, 82, 86, 95, 96, 97, 99])("caps weather code %s at 39", (weatherCode) => {
    expect(scoreWeather({ ...idealWeather, weatherCode })).toMatchObject({ score: 39, suitability: "avoid" });
  });

  it("allows ordinary rain and explains fog without a penalty", () => {
    expect(scoreWeather({ ...idealWeather, weatherCode: 61 })?.score).toBe(100);
    expect(scoreWeather({ ...idealWeather, weatherCode: 45 })).toMatchObject({ score: 100, reason: expect.stringContaining("visibility") });
  });

  it("clamps combined penalties to zero", () => {
    expect(scoreWeather({
      ...idealWeather, precipitationProbability: 100, temperature: -20, windGust: 90, snowfall: 3, weatherCode: 97,
    })).toMatchObject({ score: 0, suitability: "avoid" });
  });

  it("classifies at the caution and recommended boundaries", () => {
    expect(scoreWeather({ ...idealWeather, windGust: 40 })?.suitability).toBe("recommended");
    expect(scoreWeather({ ...idealWeather, precipitationProbability: 70 })?.suitability).toBe("caution");
    expect(scoreWeather({ ...idealWeather, precipitationProbability: 70, windGust: 25 })?.suitability).toBe("avoid");
  });

  it("rejects incomplete or invalid weather", () => {
    expect(scoreWeather({ ...idealWeather, temperature: NaN })).toBeNull();
    expect(scoreWeather({ ...idealWeather, precipitationProbability: 101 })).toBeNull();
    expect(scoreWeather({ ...idealWeather, windGust: -1 })).toBeNull();
    expect(scoreWeather({ ...idealWeather, snowfall: Infinity })).toBeNull();
    expect(scoreWeather({ ...idealWeather, precipitation: undefined as unknown as number })).toBeNull();
  });
});

describe("slot calculation and ranking", () => {
  it("assigns preceding-hour rain, snow, gusts and WMO codes to one slot", () => {
    const forecast = weeklyForecast();
    patchHour(forecast, date, "10:00", { precipitation: 9, snowfall: 2, precipitationProbability: 100, windGust: 99, weatherCode: 97 });
    patchHour(forecast, date, "11:00", { precipitation: 1, snowfall: 0.1, precipitationProbability: 24, windGust: 23 });
    patchHour(forecast, date, "12:00", { precipitation: 3, snowfall: 0.2, precipitationProbability: 41, windGust: 43, weatherCode: 66 });
    const first = recommendSlot(forecast, date, "10:00");
    const second = recommendSlot(forecast, date, "12:00");
    expect(first?.weather).toMatchObject({ precipitation: 4, precipitationProbability: 41, windGust: 43, weatherCode: 66 });
    expect(first?.weather.snowfall).toBeCloseTo(0.3);
    expect(second?.weather).toMatchObject({ precipitation: 0, precipitationProbability: 0, snowfall: 0, windGust: 12, weatherCode: 0 });
  });

  it("places instantaneous fog only in the slot beginning at its timestamp", () => {
    const forecast = weeklyForecast();
    patchHour(forecast, date, "12:00", { weatherCode: 45 });
    expect(recommendSlot(forecast, date, "10:00")?.weather.weatherCode).toBe(0);
    expect(recommendSlot(forecast, date, "12:00")?.reason).toContain("Fog");
  });

  it("uses half-weighted endpoint temperatures and a full-hour midpoint", () => {
    const forecast = weeklyForecast();
    patchHour(forecast, date, "10:00", { temperature: 0 });
    patchHour(forecast, date, "11:00", { temperature: 10 });
    patchHour(forecast, date, "12:00", { temperature: 20 });
    expect(recommendSlot(forecast, date, "10:00")?.weather.temperature).toBe(10);
  });

  it("explains reduced winter daylight during the late slot", () => {
    expect(recommendSlot(weeklyForecast(), date, "16:00")?.reason).toContain("Daylight");
    expect(recommendSlot(weeklyForecast("2027-06-30"), "2027-06-30", "16:00")?.reason).not.toContain("Daylight");
  });

  it("returns unavailable for a missing hour or invalid input", () => {
    const forecast = weeklyForecast();
    patchHour(forecast, date, "11:00", { time: 0 });
    expect(recommendSlot(forecast, date, "10:00")).toBeNull();
    expect(recommendSlot(forecast, date, "12:00")?.score).toBe(100);
    expect(recommendSlot(forecast, "2027-01-99", "10:00")).toBeNull();
    patchHour(forecast, date, "13:00", { temperature: NaN });
    expect(recommendSlot(forecast, date, "12:00")).toBeNull();
  });

  it("ranks by score, then earliest date and time", () => {
    const forecast = weeklyForecast();
    patchHour(forecast, date, "11:00", { precipitationProbability: 90 });
    const report = buildRecommendations(forecast, beforeSlots);
    expect(report.slots).toHaveLength(28);
    expect(report.bestSlot).toMatchObject({ date, start: "12:00", score: 100 });
    expect(report.slots[3]).toMatchObject({ date: "2027-01-09", start: "10:00" });
    expect(report.slots.at(-1)).toMatchObject({ date, start: "10:00", score: 60 });
    expect(buildRecommendations(forecast, beforeSlots)).toEqual(report);
  });

  it("ranks days by best slot and retains a calendar-ordered forecast", () => {
    const forecast = weeklyForecast();
    for (const time of ["11:00", "13:00", "15:00", "17:00"]) {
      patchHour(forecast, date, time, { weatherCode: 95 });
    }
    const report = buildRecommendations(forecast, beforeSlots);
    expect(report.days).toHaveLength(7);
    expect(report.days[0].bestSlot).toMatchObject({ score: 39, start: "10:00" });
    expect(report.rankedDays[0].date).toBe("2027-01-09");
    expect(report.rankedDays.at(-1)?.date).toBe(date);
  });

  it("excludes started slots and keeps today's forecast", () => {
    const forecast = weeklyForecast();
    expect(buildRecommendations(forecast, new Date(date + "T15:00:00Z")).slots).toHaveLength(27);
    const closed = buildRecommendations(forecast, new Date(date + "T22:30:00Z"));
    expect(closed.slots).toHaveLength(24);
    expect(closed.days[0]).toMatchObject({ date, bestSlot: null });
    expect(closed.rankedDays).toHaveLength(6);
  });

  it.each([
    ["2026-03-05", "2026-03-08", "2026-03-08T14:00:00Z"],
    ["2026-10-28", "2026-11-01", "2026-11-01T15:00:00Z"],
  ])("uses genuine local slot intervals during Toronto DST transitions", (start, transition, atOpening) => {
    const forecast = weeklyForecast(start);
    patchHour(forecast, transition, "12:00", { weatherCode: 97 });
    expect(recommendSlot(forecast, transition, "10:00")?.score).toBe(39);
    const report = buildRecommendations(forecast, new Date(atOpening));
    expect(report.slots[0]).toMatchObject({ date: transition, start: "12:00" });
  });
});
