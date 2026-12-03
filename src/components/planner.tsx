"use client";

import { useRef, useState } from "react";
import { ArrowUpRight, CalendarPlus, Clock3, House, MapPin } from "lucide-react";
import { CITIES, type CityId } from "@/lib/cities";
import type { SlotRecommendation } from "@/lib/types";
import { BestShowing } from "./best-showing";
import { CityPicker } from "./city-picker";
import { useForecast, useShowings } from "./planner-api";
import { RankedSlots } from "./ranked-slots";
import { SavedShowings } from "./saved-showings";
import { ShowingForm } from "./showing-form";
import { WeatherStatus } from "./weather-status";
import { WeeklyForecast } from "./weekly-forecast";

export function Planner() {
  const [city, setCity] = useState<CityId>("toronto");
  const [selection, setSelection] = useState<{ date: string; start: SlotRecommendation["start"] }>();
  const forecast = useForecast(city);
  const showings = useShowings();
  const addressInput = useRef<HTMLInputElement>(null);

  function planSlot(slot: SlotRecommendation) {
    setSelection({ date: slot.date, start: slot.start });
    document.getElementById("plan-showing")?.scrollIntoView({ block: "start" });
    addressInput.current?.focus({ preventScroll: true });
  }

  const book = forecast.data?.freshness === "fresh" ? planSlot : undefined;

  return (
    <>
      <a href="#main-content" className="skip-link">Skip to planner</a>
      <header className="topbar">
        <div className="shell topbar-inner">
          <a href="#main-content" className="brand">
            <span className="brand-mark"><House size={21} strokeWidth={1.8} aria-hidden="true" /></span>
            <span>Showing Day Planner</span>
          </a>
          <nav aria-label="Planner sections" className="topbar-nav">
            <a className="nav-link" href="#weekly-forecast">Forecast</a>
            <a className="nav-link" href="#saved-showings">Saved showings</a>
            <a className="button button-secondary topbar-action" href="#plan-showing">
              <CalendarPlus size={16} aria-hidden="true" />
              <span>Plan a showing</span>
            </a>
          </nav>
        </div>
      </header>

      <main id="main-content" className="shell">
        <section className="planner-intro" aria-labelledby="planner-heading">
          <div>
            <div className="planner-region"><MapPin size={15} aria-hidden="true" /> Greater Toronto Area</div>
            <h1 id="planner-heading">Pick a better showing day.</h1>
            <p>Find the best windows for your property showings and keep an eye on the weather after you book.</p>
          </div>
          <div className="intro-controls">
            <CityPicker id="forecast-city" label="Forecast city" city={city} onChange={setCity} locationIcon />
            <div className="timezone-label"><Clock3 size={15} aria-hidden="true" /> All times in Toronto</div>
          </div>
        </section>

        <WeatherStatus {...forecast} city={CITIES[city].name} />

        <div className="planner-grid">
          <div className="planner-main grid min-w-0 content-start">
            <BestShowing slot={forecast.data?.bestSlot} pending={forecast.pending} error={Boolean(forecast.error)} book={book} />
            <WeeklyForecast data={forecast.data} pending={forecast.pending} />
            <RankedSlots key={city} slots={forecast.data?.slots} pending={forecast.pending} book={book} />
          </div>
          <div className="planner-sidebar grid min-w-0 content-start">
            <ShowingForm
              city={city}
              onCityChange={setCity}
              data={forecast.data}
              forecastPending={forecast.pending}
              selection={selection}
              onSelectionChange={setSelection}
              onSaved={showings.refresh}
              addressInput={addressInput}
            />
            <SavedShowings {...showings} />
          </div>
        </div>
      </main>

      <footer className="planner-footer">
        <div className="shell footer-inner">
          <p>Showing scores are planning estimates based on city-level forecasts.</p>
          <a className="flex items-center gap-1.5" href="https://open-meteo.com/">Weather data by Open-Meteo <ArrowUpRight size={15} aria-hidden="true" /></a>
        </div>
      </footer>
    </>
  );
}
