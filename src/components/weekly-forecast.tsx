import { CalendarDays, Droplets, Snowflake, Wind } from "lucide-react";
import type { ForecastDay, WeatherResponse } from "@/lib/types";
import { TORONTO_TIME_ZONE } from "@/lib/timezone";
import { weatherDescription } from "@/lib/weather-codes";
import { SlotTime, WeatherIcon, suitabilityLabels, temperature } from "./weather-display";

const weekdayFormat = new Intl.DateTimeFormat("en-CA", { weekday: "short", timeZone: TORONTO_TIME_ZONE });
const dateFormat = new Intl.DateTimeFormat("en-CA", { month: "short", day: "numeric", timeZone: TORONTO_TIME_ZONE });

function DayCard({ day, rank, today }: { day: ForecastDay; rank?: number; today: boolean }) {
  const date = new Date(`${day.date}T12:00:00Z`);
  const description = weatherDescription(day.weatherCode);

  return (
    <li className="day-card" data-today={today || undefined}>
      <time dateTime={day.date}>
        <strong>{today ? "Today" : weekdayFormat.format(date)}</strong>
        <span>{dateFormat.format(date)}</span>
      </time>
      <div className="day-condition">
        <WeatherIcon code={day.weatherCode} />
        <span>{description}</span>
      </div>
      <div className="day-temperatures">
        <strong><span className="sr-only">High </span>{temperature(day.maxTemperature)}</strong>
        <span><span className="sr-only">Low </span>{temperature(day.minTemperature)}</span>
      </div>
      <ul className="day-metrics">
        <li title="Maximum precipitation chance">
          <Droplets size={13} aria-hidden="true" /><span className="sr-only">Precipitation chance </span>{day.precipitationProbability}%
        </li>
        <li title="Maximum sustained wind speed">
          <Wind size={13} aria-hidden="true" /><span className="sr-only">Wind </span>{Math.round(day.windSpeed)} km/h
        </li>
        <li className="day-gust">Gusts {Math.round(day.windGust)} km/h</li>
        {day.snowfall > 0 && (
          <li><Snowflake size={13} aria-hidden="true" />{day.snowfall} cm snow</li>
        )}
      </ul>
      <div className="day-slot">
        {day.bestSlot && rank !== undefined ? (
          <>
            <span className={`day-rank day-rank-${day.bestSlot.suitability}`}>Day rank {rank}</span>
            <span className="day-slot-time"><SlotTime start={day.bestSlot.start} end={day.bestSlot.end} /></span>
            <span className="day-slot-score">{suitabilityLabels[day.bestSlot.suitability]} · {day.bestSlot.score}/100</span>
            <details className="day-reason">
              <summary>Why this slot</summary>
              <p>{day.bestSlot.reason}</p>
            </details>
          </>
        ) : <span className="day-slot-time">No upcoming slots</span>}
      </div>
    </li>
  );
}

export function WeeklyForecast({ data, pending }: { data?: WeatherResponse; pending: boolean }) {
  const ranks = new Map(data?.rankedDays.map((day, index) => [day.date, index + 1]));

  return (
    <section id="weekly-forecast" className="section-block" aria-labelledby="weekly-heading" aria-busy={pending}>
      <div className="section-heading">
        <div className="section-icon"><CalendarDays size={20} aria-hidden="true" /></div>
        <div>
          <h2 id="weekly-heading">7-day forecast</h2>
          <p>Weather from 10 am to 6 pm · Ranked by each day’s best upcoming slot</p>
        </div>
      </div>
      {data && <ul className="forecast-grid">{data.days.map((day, index) => <DayCard key={day.date} day={day} rank={ranks.get(day.date)} today={index === 0} />)}</ul>}
      {pending && (
        <ul className="forecast-grid" aria-hidden="true">
          {Array.from({ length: 7 }, (_, index) => <li key={index} className="day-card skeleton-day"><span /><span /><span /></li>)}
        </ul>
      )}
      {!data && !pending && <p className="empty-message">The seven-day outlook will appear when the forecast is available.</p>}
    </section>
  );
}
