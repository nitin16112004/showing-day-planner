import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as weatherGET } from "@/app/api/weather/route";
import { GET as showingsGET, POST as showingsPOST } from "@/app/api/showings/route";
import { ApiError } from "@/lib/server/api";
import { forecastFixture, NOW } from "./forecast-fixtures";

const { getForecast, list, save } = vi.hoisted(() => ({ getForecast: vi.fn(), list: vi.fn(), save: vi.fn() }));
vi.mock("@/lib/server/weather-cache", () => ({ getForecast }));
vi.mock("@/lib/server/showing-service", () => ({ showingService: { list, save } }));

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
});

afterEach(() => vi.useRealTimers());

describe("weather route", () => {
  it.each(["city=hamilton", "city=toronto&city=milton"])("rejects unsupported or ambiguous cities (%s)", async (query) => {
    const response = await weatherGET(new Request(`http://localhost/api/weather?${query}`));
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: { code: "invalid_city" } });
    expect(getForecast).not.toHaveBeenCalled();
  });

  it("returns seven days, rankings and freshness for Toronto by default", async () => {
    getForecast.mockResolvedValueOnce({ forecast: forecastFixture(), fetchedAt: NOW.toISOString(), freshness: "stale" });
    const response = await weatherGET(new Request("http://localhost/api/weather"));
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.status).toBe(200);
    const payload = await response.json();
    expect(payload).toMatchObject({ city: "toronto", freshness: "stale", fetchedAt: NOW.toISOString(), bestSlot: { score: 100 } });
    expect(payload.days).toHaveLength(7);
    expect(payload.rankedDays).toHaveLength(7);
    expect(payload.slots).toHaveLength(27);
  });

  it("returns a safe, retryable response when the upstream has failed", async () => {
    getForecast.mockRejectedValueOnce(new ApiError(503, "forecast_unavailable", "Weather is temporarily unavailable."));
    const response = await weatherGET(new Request("http://localhost/api/weather?city=oakville"));
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ error: { code: "forecast_unavailable" } });
    expect(getForecast).toHaveBeenCalledWith("oakville");
  });

  it("revalidates if a request crosses midnight and the fetched seven-day window shifted", async () => {
    const midnight = new Date("2026-07-16T04:00:00Z");
    vi.setSystemTime(new Date(midnight.getTime() - 1));
    getForecast.mockImplementationOnce(async () => {
      vi.setSystemTime(midnight);
      return { forecast: forecastFixture(), fetchedAt: NOW.toISOString(), freshness: "fresh" };
    });
    getForecast.mockResolvedValueOnce({ forecast: forecastFixture(0, midnight.toISOString()), fetchedAt: midnight.toISOString(), freshness: "fresh" });
    const response = await weatherGET(new Request("http://localhost/api/weather?city=toronto"));
    const payload = await response.json();
    expect(response.status).toBe(200);
    expect(payload.days).toHaveLength(7);
    expect(payload.days[0].date).toBe("2026-07-16");
    expect(payload.days[6].date).toBe("2026-07-22");
    expect(getForecast).toHaveBeenCalledTimes(2);
  });
});

describe("showings route", () => {
  function post(body: string, headers: Record<string, string> = {}) {
    return showingsPOST(new Request("http://localhost/api/showings", {
      method: "POST", body, headers: { "Content-Type": "application/json", ...headers },
    }));
  }

  it("returns a cache-disabled empty list", async () => {
    list.mockResolvedValueOnce([]);
    const response = await showingsGET();
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(await response.json()).toEqual({ showings: [] });
  });

  it("forwards validated transport JSON and returns 201 for create or 200 for replay", async () => {
    save.mockResolvedValueOnce({ created: true, showing: { id: "created" } });
    save.mockResolvedValueOnce({ created: false, showing: { id: "existing" } });
    expect((await post('{"cityId":"toronto"}', { Origin: "http://localhost" })).status).toBe(201);
    expect((await post('{}')).status).toBe(200);
    expect(save.mock.calls).toEqual([[{ cityId: "toronto" }], [{}]]);
  });

  it.each([
    { body: "{}", headers: { Origin: "https://other.example" }, status: 403, code: "invalid_origin" },
    { body: "{}", headers: { "Sec-Fetch-Site": "cross-site" }, status: 403, code: "invalid_origin" },
    { body: "{}", headers: { "Content-Type": "text/plain" }, status: 415, code: "unsupported_media_type" },
    { body: "{", headers: {}, status: 400, code: "invalid_json" },
    { body: "a".repeat(2_049), headers: {}, status: 413, code: "request_too_large" },
    { body: "{}", headers: { "Content-Length": "2049" }, status: 413, code: "request_too_large" },
  ])("returns $status $code before passing a bad request to showing storage", async ({ body, headers, status, code }) => {
    const response = await post(body, headers as Record<string, string>);
    expect(response.status).toBe(status);
    expect(await response.json()).toMatchObject({ error: { code } });
    expect(save).not.toHaveBeenCalled();
  });
});
