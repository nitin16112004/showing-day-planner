import { CircleAlert, Clock3, LoaderCircle, RefreshCw } from "lucide-react";
import { formatTorontoTimestamp } from "@/lib/timezone";
import type { WeatherResponse } from "@/lib/types";

export function WeatherStatus({ data, pending, error, city, retry }: {
  data?: WeatherResponse;
  pending: boolean;
  error?: string;
  city: string;
  retry: () => void;
}) {
  return (
    <>
      <div className="forecast-status" aria-live="polite">
        {pending && <><LoaderCircle className="animate-spin" size={14} aria-hidden="true" /> Loading {city} forecast…</>}
        {error && <><CircleAlert size={14} aria-hidden="true" /> Forecast unavailable</>}
        {data && (
          <>
            <span className={`freshness-dot ${data.freshness}`} aria-hidden="true" />
            <span>
              <strong>{data.freshness === "fresh" ? "Forecast current" : "Stale forecast"}</strong>
              <span className="status-divider" aria-hidden="true"> · </span>
              Last updated <time dateTime={data.fetchedAt}>{formatTorontoTimestamp(data.fetchedAt)}</time>
            </span>
          </>
        )}
      </div>
      {error && (
        <div className="feedback feedback-error">
          <CircleAlert size={20} aria-hidden="true" />
          <div role="alert">
            <strong>Could not load the forecast</strong>
            <p>{error}</p>
          </div>
          <button type="button" className="button button-secondary button-small" onClick={retry}>
            <RefreshCw size={14} aria-hidden="true" /> Retry
          </button>
        </div>
      )}
      {data?.freshness === "stale" && (
        <div className="feedback feedback-warning">
          <Clock3 size={20} aria-hidden="true" />
          <div role="status">
            <strong>The latest forecast is unavailable</strong>
            <p>These recommendations use the last successful forecast. Saving requires a current forecast.</p>
          </div>
          <button type="button" className="button button-secondary button-small" onClick={retry}>
            <RefreshCw size={14} aria-hidden="true" /> Retry
          </button>
        </div>
      )}
    </>
  );
}
