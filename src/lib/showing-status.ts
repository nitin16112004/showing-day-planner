import type { CityId } from "./cities";
import { SCORE_RULES } from "./recommendation";
import type { SlotStart } from "./timezone";
import type { SlotRecommendation } from "./types";

export type ShowingStatus = "worsened" | "already-unsuitable" | "unchanged" | "stale" | "unavailable";

export interface BookingInput {
  cityId: CityId;
  propertyAddress: string;
  agentName: string;
  date: string;
  slotStart: SlotStart;
  requestId: string;
}

export interface ShowingSnapshot {
  forecast: SlotRecommendation;
  fetchedAt: string;
  freshness: "fresh" | "stale";
}

export interface SavedShowing {
  id: string;
  cityId: CityId;
  propertyAddress: string;
  agentName: string;
  date: string;
  slotStart: SlotStart;
  slotEnd: SlotRecommendation["end"];
  createdAt: string;
  booked: ShowingSnapshot;
  current: ShowingSnapshot | null;
  status: ShowingStatus;
}

export function getShowingStatus(booked: ShowingSnapshot, current: ShowingSnapshot | null): ShowingStatus {
  if (booked.forecast.score < SCORE_RULES.cautionMinimum) return "already-unsuitable";
  if (!current) return "unavailable";
  if (current.freshness === "stale") return "stale";
  return current.forecast.score < SCORE_RULES.cautionMinimum ? "worsened" : "unchanged";
}
