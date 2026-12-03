import { CalendarClock, Clock3, MapPin, RefreshCw, TriangleAlert } from "lucide-react";
import { CITIES } from "@/lib/cities";
import type { SavedShowing } from "@/lib/showing-status";
import { formatTorontoTimestamp } from "@/lib/timezone";
import { weatherDescription } from "@/lib/weather-codes";
import { SlotDate, SlotTime, SuitabilityBadge, temperature } from "./weather-display";

function Snapshot({ label, snapshot }: { label: string; snapshot: SavedShowing["current"] }) {
  if (!snapshot) {
    return (
      <div className="snapshot">
        <span className="snapshot-label">{label}</span>
        <span className="text-muted">Unavailable</span>
      </div>
    );
  }

  const { forecast, fetchedAt, freshness } = snapshot;
  return (
    <div className="snapshot">
      <span className="snapshot-label">{label} {freshness === "stale" && "(stale)"}</span>
      <div className="snapshot-score">
        <strong>{forecast.score}<small>/100</small></strong>
        <SuitabilityBadge suitability={forecast.suitability} />
      </div>
      <span>{weatherDescription(forecast.weather.weatherCode)} · {temperature(forecast.weather.temperature)}</span>
      {freshness === "stale" && <time className="snapshot-time" dateTime={fetchedAt}>{formatTorontoTimestamp(fetchedAt)}</time>}
    </div>
  );
}

function ShowingCard({ showing }: { showing: SavedShowing }) {
  return (
    <article className="saved-card surface">
      <h3>{showing.propertyAddress}</h3>
      <p className="saved-location"><MapPin size={14} aria-hidden="true" /> {CITIES[showing.cityId].name} <span aria-hidden="true">·</span> {showing.agentName}</p>
      <p className="saved-date"><Clock3 size={15} aria-hidden="true" /> <span><SlotDate date={showing.date} /> · <SlotTime start={showing.slotStart} end={showing.slotEnd} /></span></p>
      {showing.status === "worsened" && (
        <p className="saved-warning saved-warning-danger"><TriangleAlert size={15} aria-hidden="true" /> Weather has worsened since booking</p>
      )}
      {showing.status === "already-unsuitable" && (
        <p className="saved-warning"><TriangleAlert size={15} aria-hidden="true" /> Unsuitable when booked</p>
      )}
      {showing.current?.freshness === "stale" && <p className="saved-warning"><Clock3 size={15} aria-hidden="true" /> Current forecast is stale</p>}
      {!showing.current && <p className="saved-warning"><Clock3 size={15} aria-hidden="true" /> Current forecast unavailable</p>}
      <div className="snapshot-grid">
        <Snapshot label="At booking" snapshot={showing.booked} />
        <Snapshot label="Latest forecast" snapshot={showing.current} />
      </div>
    </article>
  );
}

export function SavedShowings({ data, pending, error, refresh }: {
  data?: SavedShowing[];
  pending: boolean;
  error?: string;
  refresh: () => void;
}) {
  return (
    <section id="saved-showings" className="section-block" aria-labelledby="saved-heading" aria-busy={pending}>
      <div className="section-heading section-heading-action">
        <div className="section-icon"><CalendarClock size={20} aria-hidden="true" /></div>
        <div>
          <h2 id="saved-heading">Upcoming saved showings</h2>
          <p>Across all six cities · Toronto time</p>
        </div>
        <button
          type="button"
          className="button button-icon"
          aria-label="Refresh saved showings"
          onClick={refresh}
          disabled={pending}
        >
          <RefreshCw size={16} className={pending ? "animate-spin" : undefined} aria-hidden="true" />
        </button>
      </div>
      {pending && <p className="empty-message" role="status">{data ? "Refreshing saved showings…" : "Loading saved showings…"}</p>}
      {error && (
        <div className="feedback feedback-error">
          <TriangleAlert size={18} aria-hidden="true" />
          <div role="alert"><strong>Could not load saved showings</strong><p>{error}</p></div>
          <button type="button" className="button button-secondary button-small" onClick={refresh}>Retry</button>
        </div>
      )}
      {data && data.length > 0 && (
        <div className="saved-list">{data.map((showing) => <ShowingCard key={showing.id} showing={showing} />)}</div>
      )}
      {!error && !pending && data?.length === 0 && (
        <div className="saved-empty">
          <CalendarClock size={23} aria-hidden="true" />
          <div><strong>No upcoming showings</strong><p>Save a showing to see it here and track its weather.</p></div>
        </div>
      )}
    </section>
  );
}
