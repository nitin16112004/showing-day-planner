import { describe, expect, it, vi } from "vitest";
import { createShowingService } from "@/lib/server/showing-service";
import { createWeatherService, WEATHER_TTL_MS, type ForecastCoverage, type WeatherData } from "@/lib/server/weather-cache";
import type { BookingInput, SavedShowing, ShowingSnapshot } from "@/lib/showing-status";
import type { CityId } from "@/lib/cities";
import { forecastFixture, NOW, TODAY } from "./forecast-fixtures";

const booking: BookingInput = {
  requestId: "172de9d2-ad3d-461b-8223-d5fb42c26670", cityId: "toronto",
  propertyAddress: "18 Mockingbird Walk", agentName: "Casey Example", date: TODAY, slotStart: "12:00",
};

function weather(probability = 0, freshness: WeatherData["freshness"] = "fresh"): WeatherData {
  return { forecast: forecastFixture(probability), fetchedAt: NOW.toISOString(), freshness };
}

function store(input: BookingInput, snapshot: ShowingSnapshot): Omit<SavedShowing, "current" | "status"> {
  return {
    id: input.requestId, cityId: input.cityId, propertyAddress: input.propertyAddress, agentName: input.agentName,
    date: input.date, slotStart: input.slotStart, slotEnd: snapshot.forecast.end, booked: snapshot, createdAt: NOW.toISOString(),
  };
}

function setup() {
  const dependencies = {
    find: vi.fn<(_: string) => Promise<ReturnType<typeof store> | null>>().mockResolvedValue(null),
    list: vi.fn<(_: string, _last: string) => Promise<ReturnType<typeof store>[]>>().mockResolvedValue([]),
    insert: vi.fn(async (input: BookingInput, snapshot: ShowingSnapshot) => ({ outcome: "created" as const, showing: store(input, snapshot) })),
    weather: vi.fn<(_: CityId, _coverage: ForecastCoverage) => Promise<WeatherData>>().mockResolvedValue(weather()),
    now: () => NOW,
  };
  return { dependencies, service: createShowingService(dependencies) };
}

describe("saved showing service", () => {
  it("trims valid details and calculates the booking snapshot before saving", async () => {
    const { dependencies, service } = setup();
    dependencies.weather.mockResolvedValue(weather(85));
    const saved = await service.save({ ...booking, agentName: "  Casey Example " });
    expect(saved).toMatchObject({ created: true, showing: { id: booking.requestId, status: "already-unsuitable", booked: { forecast: { score: 40 } } } });
    expect(dependencies.insert).toHaveBeenCalledWith(booking, expect.objectContaining({
      freshness: "fresh", fetchedAt: NOW.toISOString(), forecast: expect.objectContaining({ start: "12:00", end: "14:00", date: TODAY, score: 40 }),
    }));
    expect(dependencies.weather).toHaveBeenCalledWith("toronto", "week");
  });

  it.each([
    { date: "2026-02-31" }, { slotStart: "19:00" }, { cityId: "hamilton" },
    { agentName: "   " }, { propertyAddress: undefined }, { requestId: "not-a-uuid" }, { booked_score: 100 },
  ])("rejects invalid or client-supplied booking fields (%j)", async (invalid) => {
    const { dependencies, service } = setup();
    await expect(service.save({ ...booking, ...invalid })).rejects.toMatchObject({ status: 400, code: "invalid_booking" });
    expect(dependencies.find).not.toHaveBeenCalled();
    expect(dependencies.insert).not.toHaveBeenCalled();
  });

  it.each([{ slotStart: "10:00" }, { date: "2026-07-22" }])("rejects time slots outside the permitted Toronto window (%j)", async (invalid) => {
    const { dependencies, service } = setup();
    await expect(service.save({ ...booking, ...invalid })).rejects.toMatchObject({ status: 422, code: "expired_slot" });
    expect(dependencies.weather).not.toHaveBeenCalled();
  });

  it("requires a fresh, available forecast before inserting", async () => {
    const { dependencies, service } = setup();
    dependencies.weather.mockResolvedValueOnce(weather(0, "stale")).mockRejectedValueOnce(new Error("Provider offline"));
    await expect(service.save(booking)).rejects.toMatchObject({ status: 503, code: "forecast_unavailable" });
    await expect(service.save(booking)).rejects.toMatchObject({ status: 503, code: "forecast_unavailable" });
    expect(dependencies.insert).not.toHaveBeenCalled();
  });

  it("returns an existing booking on an idempotent retry without overwriting its original snapshot", async () => {
    const { dependencies, service } = setup();
    const { showing } = await service.save(booking);
    dependencies.find.mockResolvedValueOnce(showing);
    dependencies.weather.mockResolvedValueOnce(weather(90));
    const retry = await service.save(booking);
    expect(retry).toMatchObject({ created: false, showing: { booked: showing.booked, status: "worsened" } });
    expect(dependencies.insert).toHaveBeenCalledOnce();
    dependencies.find.mockResolvedValueOnce(showing);
    await expect(service.save({ ...booking, propertyAddress: "Different address" })).rejects.toMatchObject({ status: 409 });
  });

  it("groups current forecasts by city, isolates failures, and exposes weather statuses", async () => {
    const { dependencies, service } = setup();
    const { showing } = await service.save(booking);
    const earlier = { ...showing, slotStart: "10:00" as const };
    const goodBrampton = { ...showing, cityId: "brampton" as const };
    const goodMilton = { ...showing, cityId: "milton" as const };
    const badMilton = {
      ...goodMilton, booked: { ...showing.booked, forecast: { ...showing.booked.forecast, score: 45, suitability: "avoid" as const } },
    };
    dependencies.list.mockResolvedValueOnce([earlier, showing, showing, goodBrampton, goodMilton, badMilton]);
    dependencies.weather.mockClear();
    dependencies.weather.mockImplementation(async (city) => {
      if (city === "brampton") throw new Error("Provider unavailable");
      return city === "toronto" ? weather(90) : weather(90, "stale");
    });

    const results = await service.list();
    expect(results.map(({ status }) => status)).toEqual(["worsened", "worsened", "unavailable", "stale", "already-unsuitable"]);
    expect(results[0].booked.forecast.score).toBe(100);
    expect(results[0].current?.forecast.score).toBe(40);
    expect(results[3].current?.freshness).toBe("stale");
    expect(results[2].current).toBeNull();
    expect(dependencies.weather).toHaveBeenCalledTimes(3);
    expect(dependencies.list).toHaveBeenCalledWith(TODAY, "2026-07-21");
  });

  it("labels a saved interval stale across midnight, while leaving a missing interval unavailable", async () => {
    const { dependencies, service } = setup();
    const { showing } = await service.save(booking);
    const laterDate = "2026-07-21";
    const uncovered = {
      ...showing, date: laterDate, booked: { ...showing.booked, forecast: { ...showing.booked.forecast, date: laterDate } },
    };
    const fetched = NOW.getTime() - 12 * WEATHER_TTL_MS;
    const fetchForecast = vi.fn().mockRejectedValue(new Error("Provider unavailable"));
    dependencies.weather.mockImplementation(createWeatherService({
      now: () => NOW,
      read: vi.fn().mockResolvedValue({
        forecast_data: forecastFixture(90, "2026-07-14T04:00:00Z"),
        fetched_at: new Date(fetched).toISOString(),
        expires_at: new Date(fetched + WEATHER_TTL_MS).toISOString(),
      }),
      write: vi.fn(),
      fetchForecast,
    }));
    dependencies.list.mockResolvedValueOnce([showing, uncovered]);

    const results = await service.list();
    expect(results[0]).toMatchObject({ status: "stale", current: { freshness: "stale", forecast: { score: 40 } } });
    expect(results[1]).toMatchObject({ status: "unavailable", current: null });
    expect(fetchForecast).toHaveBeenCalledOnce();
  });
});
