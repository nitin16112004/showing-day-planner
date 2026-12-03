import { Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudRain, CloudSnow, CloudSun, Sun } from "lucide-react";
import { formatSlotTime, formatTorontoDate } from "@/lib/timezone";
import type { SlotRecommendation } from "@/lib/types";

export const suitabilityLabels = {
  recommended: "Recommended",
  caution: "Use caution",
  avoid: "Avoid",
};

export function SuitabilityBadge({ suitability }: { suitability: SlotRecommendation["suitability"] }) {
  return <span className={`suitability suitability-${suitability}`}>{suitabilityLabels[suitability]}</span>;
}

export function WeatherIcon({ code, size = 24 }: { code: number; size?: number }) {
  const Icon = code === 0 ? Sun
    : code < 3 ? CloudSun
    : code === 3 ? Cloud
    : code <= 48 ? CloudFog
    : code <= 57 ? CloudDrizzle
    : code <= 67 ? CloudRain
    : code <= 77 || code === 85 || code === 86 ? CloudSnow
    : code < 95 ? CloudRain
    : CloudLightning;
  return <Icon size={size} strokeWidth={1.65} aria-hidden="true" />;
}

export function SlotTime({ start, end }: { start: string; end: string }) {
  return <>{formatSlotTime(start)} – {formatSlotTime(end)}</>;
}

export function SlotDate({ date }: { date: string }) {
  return <time dateTime={date}>{formatTorontoDate(date)}</time>;
}

export function temperature(value: number) {
  return `${Math.round(value)}°C`;
}
