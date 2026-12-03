import { ArrowRight, CalendarCheck2, Droplets, Snowflake, Thermometer, Wind } from "lucide-react";
import type { SlotRecommendation } from "@/lib/types";
import { weatherDescription } from "@/lib/weather-codes";
import { SlotDate, SlotTime, SuitabilityBadge, WeatherIcon, temperature } from "./weather-display";

export function BestShowing({ slot, pending, error, book }: {
  slot: SlotRecommendation | null | undefined;
  pending: boolean;
  error: boolean;
  book?: (slot: SlotRecommendation) => void;
}) {
  return (
    <section className="opportunity" aria-labelledby="best-heading" aria-busy={pending}>
      <div className="opportunity-heading">
        <CalendarCheck2 size={17} aria-hidden="true" />
        <h2 id="best-heading">Best showing opportunity</h2>
      </div>
      {pending && <div className="opportunity-skeleton" aria-hidden="true"><span /><span /><span /></div>}
      {!pending && !slot && (
        <div className="opportunity-empty">
          <p>{error ? "Waiting for a forecast" : "No eligible showing times"}</p>
          <span>{error ? "A weather forecast is needed to recommend a showing time." : "The forecast has no remaining showing times with complete data."}</span>
        </div>
      )}
      {slot && (
        <>
          <div className="opportunity-main">
            <div className="opportunity-window">
              <div className="opportunity-date"><SlotDate date={slot.date} /></div>
              <p className="opportunity-time"><SlotTime start={slot.start} end={slot.end} /></p>
            </div>
            <div className="opportunity-score">
              <div><strong>{slot.score}</strong><span> / 100</span></div>
              <SuitabilityBadge suitability={slot.suitability} />
            </div>
          </div>
          {slot.suitability === "avoid" && <p className="opportunity-warning">No favourable showing window was found.</p>}
          <p className="opportunity-reason">{slot.reason}</p>
          <ul className="opportunity-metrics">
            <li><WeatherIcon code={slot.weather.weatherCode} size={18} /> {weatherDescription(slot.weather.weatherCode)}</li>
            <li><Thermometer size={17} aria-hidden="true" /> {temperature(slot.weather.temperature)}</li>
            <li><Droplets size={17} aria-hidden="true" /> {slot.weather.precipitationProbability}% precip.</li>
            <li><Wind size={17} aria-hidden="true" /> {Math.round(slot.weather.windGust)} km/h gusts</li>
            {slot.weather.snowfall > 0 && <li><Snowflake size={17} aria-hidden="true" /> {slot.weather.snowfall} cm snow</li>}
          </ul>
          {book && (
            <button type="button" className="button button-gold" onClick={() => book(slot)}>
              Plan this showing <ArrowRight size={17} aria-hidden="true" />
            </button>
          )}
        </>
      )}
    </section>
  );
}
