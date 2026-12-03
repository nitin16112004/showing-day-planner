"use client";

import { useEffect, useState } from "react";
import type { CityId } from "@/lib/cities";
import type { BookingInput, SavedShowing } from "@/lib/showing-status";
import type { WeatherResponse } from "@/lib/types";

export class ApiError extends Error {
  constructor(message: string, readonly fields?: Record<string, string>) {
    super(message);
  }
}

async function request<T>(url: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(url, { ...init, cache: "no-store" });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload) {
    throw new ApiError(payload?.error?.message ?? "The service is temporarily unavailable.", payload?.error?.fields);
  }
  return payload as T;
}

function errorText(error: unknown) {
  return error instanceof ApiError ? error.message : "Check your connection and try again.";
}

type WeatherResult = { key: string; data?: WeatherResponse; error?: string };

export function useForecast(city: CityId) {
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<WeatherResult>();
  const key = `${city}:${revision}`;

  useEffect(() => {
    const controller = new AbortController();
    request<WeatherResponse>(`/api/weather?city=${city}`, { signal: controller.signal }).then(
      (data) => {
        if (!controller.signal.aborted) setResult({ key, data });
      },
      (error: unknown) => {
        if (!controller.signal.aborted) setResult({ key, error: errorText(error) });
      },
    );
    return () => controller.abort();
  }, [city, key]);

  return {
    data: result?.key === key ? result.data : undefined,
    error: result?.key === key ? result.error : undefined,
    pending: result?.key !== key,
    retry: () => setRevision((value) => value + 1),
  };
}

type ShowingsResult = { revision: number; data?: SavedShowing[]; error?: string };

export function useShowings() {
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<ShowingsResult>();

  useEffect(() => {
    const controller = new AbortController();
    request<{ showings: SavedShowing[] }>("/api/showings", { signal: controller.signal }).then(
      ({ showings }) => {
        if (!controller.signal.aborted) setResult({ revision, data: showings });
      },
      (error: unknown) => {
        if (!controller.signal.aborted) setResult({ revision, error: errorText(error) });
      },
    );
    return () => controller.abort();
  }, [revision]);

  return {
    data: result?.data,
    error: result?.revision === revision ? result.error : undefined,
    pending: result?.revision !== revision,
    refresh: () => setRevision((value) => value + 1),
  };
}

export async function saveShowing(input: BookingInput) {
  return request<{ showing: SavedShowing }>("/api/showings", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}
