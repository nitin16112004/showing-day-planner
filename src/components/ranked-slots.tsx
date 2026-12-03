import { useState } from "react";
import { ArrowRight, ChevronDown, ListOrdered } from "lucide-react";
import type { SlotRecommendation } from "@/lib/types";
import { SlotDate, SlotTime, SuitabilityBadge } from "./weather-display";

const INITIAL_SLOTS = 6;

export function RankedSlots({ slots, pending, book }: {
  slots?: SlotRecommendation[];
  pending: boolean;
  book?: (slot: SlotRecommendation) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const visibleSlots = expanded ? slots : slots?.slice(0, INITIAL_SLOTS);
  const remaining = Math.max(0, (slots?.length ?? 0) - INITIAL_SLOTS);

  return (
    <section className="section-block" aria-labelledby="slots-heading" aria-busy={pending}>
      <div className="section-heading">
        <div className="section-icon"><ListOrdered size={20} aria-hidden="true" /></div>
        <div>
          <h2 id="slots-heading">Ranked showing slots</h2>
          <p>{slots ? `${slots.length} upcoming ${slots.length === 1 ? "window" : "windows"} · Highest score first` : "Upcoming windows in order of suitability"}</p>
        </div>
      </div>
      {visibleSlots && visibleSlots.length > 0 ? (
        <div className="slot-list surface">
          <ol id="ranked-slot-list">
            {visibleSlots.map((slot, index) => (
              <li key={`${slot.date}:${slot.start}`} className="slot-row">
                <span className="slot-rank" aria-label={`Rank ${index + 1}`}>{index + 1}</span>
                <div className="slot-row-detail">
                  <div><strong><SlotDate date={slot.date} /></strong><span className="slot-row-time"><SlotTime start={slot.start} end={slot.end} /></span></div>
                  <p>{slot.reason}</p>
                </div>
                <div className="slot-row-suitability"><strong>{slot.score}<span>/100</span></strong><SuitabilityBadge suitability={slot.suitability} /></div>
                {book && (
                  <button
                    type="button"
                    className="button button-icon slot-plan"
                    onClick={() => book(slot)}
                    aria-label={`Plan the showing on ${slot.date} at ${slot.start} Toronto time`}
                  >
                    <ArrowRight size={17} aria-hidden="true" />
                  </button>
                )}
              </li>
            ))}
          </ol>
          {remaining > 0 && (
            <button
              type="button"
              className="list-toggle"
              aria-expanded={expanded}
              aria-controls="ranked-slot-list"
              onClick={() => setExpanded((value) => !value)}
            >
              {expanded ? "Show fewer slots" : `Show all ${slots?.length} slots`}
              <ChevronDown className={expanded ? "rotate-180" : undefined} size={16} aria-hidden="true" />
            </button>
          )}
        </div>
      ) : (
        <p className="empty-message">
          {pending ? "Finding upcoming showing windows…" : slots ? "No upcoming slots with complete forecasts." : "Rankings will appear when the forecast is available."}
        </p>
      )}
    </section>
  );
}
