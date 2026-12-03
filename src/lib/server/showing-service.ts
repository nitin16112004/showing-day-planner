import "server-only";

import { z } from "zod";
import { citySchema, type CityId } from "../cities";
import { recommendSlot } from "../recommendation";
import { getShowingStatus, type BookingInput, type SavedShowing, type ShowingSnapshot } from "../showing-status";
import { addCalendarDays, FORECAST_DAYS, SLOT_DEFINITIONS, torontoDate } from "../timezone";
import { bookingSchema, isBookableTime, slotStartSchema } from "../validation";
import { slotWeatherSchema } from "../weather-normalization";
import { ApiError } from "./api";
import { databaseError, getSupabase } from "./supabase";
import { getForecast, type ForecastCoverage, type WeatherData } from "./weather-cache";

type StoredShowing = Omit<SavedShowing, "current" | "status">;
type InsertResult =
  | { outcome: "created" | "existing"; showing: StoredShowing }
  | { outcome: "expired" }
  | { outcome: "quota" };

interface ShowingDependencies {
  find(id: string): Promise<StoredShowing | null>;
  list(today: string, lastDay: string): Promise<StoredShowing[]>;
  insert(booking: BookingInput, snapshot: ShowingSnapshot): Promise<InsertResult>;
  weather(city: CityId, coverage: ForecastCoverage): Promise<WeatherData>;
  now(): Date;
}

function snapshotFor(weather: WeatherData | null, date: string, start: BookingInput["slotStart"]): ShowingSnapshot | null {
  const forecast = weather && recommendSlot(weather.forecast, date, start);
  return forecast && weather ? { forecast, fetchedAt: weather.fetchedAt, freshness: weather.freshness } : null;
}

function withCurrent(showing: StoredShowing, current: ShowingSnapshot | null): SavedShowing {
  return { ...showing, current, status: getShowingStatus(showing.booked, current) };
}

function checkReplay(stored: StoredShowing, booking: BookingInput) {
  const { cityId, propertyAddress, agentName, date, slotStart } = booking;
  if (stored.cityId !== cityId || stored.propertyAddress !== propertyAddress || stored.agentName !== agentName ||
    stored.date !== date || stored.slotStart !== slotStart) {
    throw new ApiError(409, "booking_conflict", "This request was already used for another showing. Start a new booking.");
  }
}

export function createShowingService(dependencies: ShowingDependencies) {
  const optionalWeather = (city: CityId, coverage: ForecastCoverage) => dependencies.weather(city, coverage).catch(() => null);

  return {
    async list(): Promise<SavedShowing[]> {
      const now = dependencies.now();
      const today = torontoDate(now);
      const rows = await dependencies.list(today, addCalendarDays(today, FORECAST_DAYS - 1));
      const upcoming = rows.filter((showing) => isBookableTime(showing.date, showing.slotStart, now));
      const forecasts = new Map<CityId, Promise<WeatherData | null>>();
      for (const { cityId } of upcoming) {
        if (!forecasts.has(cityId)) forecasts.set(cityId, optionalWeather(cityId, "slot"));
      }
      return Promise.all(upcoming.map(async (showing) => (
        withCurrent(showing, snapshotFor(await forecasts.get(showing.cityId) ?? null, showing.date, showing.slotStart))
      )));
    },

    async save(raw: unknown): Promise<{ showing: SavedShowing; created: boolean }> {
      const input = bookingSchema.safeParse(raw);
      if (!input.success) {
        const fields = Object.fromEntries(input.error.issues
          .filter((issue) => issue.path.length > 0)
          .map((issue) => [String(issue.path[0]), issue.path[0] === "cityId" ? "Choose a supported city." : issue.message]));
        throw new ApiError(400, "invalid_booking", "Check the showing details and try again.", fields);
      }

      const booking = input.data;
      const existing = await dependencies.find(booking.requestId);
      if (existing) {
        checkReplay(existing, booking);
        const current = snapshotFor(await optionalWeather(booking.cityId, "slot"), booking.date, booking.slotStart);
        return { created: false, showing: withCurrent(existing, current) };
      }

      if (!isBookableTime(booking.date, booking.slotStart, dependencies.now())) {
        throw new ApiError(422, "expired_slot", "Choose an upcoming Toronto time within the next seven days.", { slotStart: "Choose an upcoming time." });
      }

      const snapshot = snapshotFor(await optionalWeather(booking.cityId, "week"), booking.date, booking.slotStart);
      if (!snapshot || snapshot.freshness === "stale") {
        throw new ApiError(503, "forecast_unavailable", "A fresh forecast is required to save this showing. Try again after the weather updates.");
      }

      const result = await dependencies.insert(booking, snapshot);
      if (result.outcome === "quota") {
        throw new ApiError(429, "booking_limit", "The shared planner has reached today's booking limit. Try again tomorrow, Toronto time.");
      }
      if (result.outcome === "expired") {
        throw new ApiError(422, "expired_slot", "This showing time has passed. Choose a later time.", { slotStart: "Choose an upcoming time." });
      }
      if (result.outcome === "existing") checkReplay(result.showing, booking);
      return { created: result.outcome === "created", showing: withCurrent(result.showing, snapshot) };
    },
  };
}

const slotEndSchema = z.enum(SLOT_DEFINITIONS.map(({ end }) => end));
const scoreSchema = z.number().int().min(0).max(100);
const timestamp = z.iso.datetime({ offset: true });
const storedShowingSchema = z.object({
  id: z.uuid(),
  city_id: citySchema,
  property_address: bookingSchema.shape.propertyAddress,
  agent_name: bookingSchema.shape.agentName,
  showing_date: z.iso.date(),
  slot_start: z.string().regex(/^\d{2}:00:00$/).transform((time) => time.slice(0, 5)).pipe(slotStartSchema),
  slot_end: z.string().regex(/^\d{2}:00:00$/).transform((time) => time.slice(0, 5)).pipe(slotEndSchema),
  booked_score: scoreSchema,
  booked_forecast: z.object({
    forecast: z.object({
      date: z.iso.date(),
      start: slotStartSchema,
      end: slotEndSchema,
      score: scoreSchema,
      suitability: z.enum(["recommended", "caution", "avoid"]),
      weather: slotWeatherSchema,
      reason: z.string().min(1),
    }),
    fetchedAt: timestamp,
    freshness: z.literal("fresh"),
  }),
  created_at: timestamp,
}).refine((row) => (
  row.booked_forecast.forecast.date === row.showing_date && row.booked_forecast.forecast.start === row.slot_start &&
  row.booked_forecast.forecast.end === row.slot_end && row.booked_forecast.forecast.score === row.booked_score
));

const SHOWING_COLUMNS = "id,city_id,property_address,agent_name,showing_date,slot_start,slot_end,booked_score,booked_forecast,created_at";
// Seven possible creation dates at a maximum of 120 new showings per Toronto date.
const MAX_UPCOMING_ROWS = 840;

function storedShowing(raw: unknown): StoredShowing {
  const parsed = storedShowingSchema.safeParse(raw);
  if (!parsed.success) throw databaseError("validate showing record");
  const row = parsed.data;
  return {
    id: row.id, cityId: row.city_id, propertyAddress: row.property_address, agentName: row.agent_name,
    date: row.showing_date, slotStart: row.slot_start, slotEnd: row.slot_end,
    createdAt: row.created_at, booked: row.booked_forecast,
  };
}

export const showingService = createShowingService({
  async find(id) {
    const { data, error } = await getSupabase().from("showings").select(SHOWING_COLUMNS).eq("id", id).maybeSingle();
    if (error) throw databaseError("find showing");
    return data ? storedShowing(data) : null;
  },
  async list(today, lastDay) {
    const { data, error } = await getSupabase().from("showings").select(SHOWING_COLUMNS)
      .gte("showing_date", today).lte("showing_date", lastDay)
      .order("showing_date").order("slot_start").order("created_at").order("id").limit(MAX_UPCOMING_ROWS);
    if (error) throw databaseError("list showings");
    return data.map(storedShowing);
  },
  async insert(booking, snapshot) {
    const { data, error } = await getSupabase().rpc("save_planned_showing", {
      p_id: booking.requestId, p_city_id: booking.cityId, p_property_address: booking.propertyAddress,
      p_agent_name: booking.agentName, p_showing_date: booking.date, p_slot_start: booking.slotStart,
      p_booked_score: snapshot.forecast.score, p_booked_forecast: snapshot,
    }).single();
    const parsed = z.object({ outcome: z.enum(["created", "existing", "quota", "expired"]), showing: z.unknown() }).safeParse(data);
    if (error || !parsed.success) throw databaseError("save showing");
    const { outcome, showing } = parsed.data;
    if (outcome === "created" || outcome === "existing") return { outcome, showing: storedShowing(showing) };
    return { outcome };
  },
  weather: getForecast,
  now: () => new Date(),
});
