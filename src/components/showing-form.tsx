import { useRef, useState, type FormEvent, type RefObject } from "react";
import { CalendarPlus, Check, ChevronDown, CircleAlert, Info, LoaderCircle } from "lucide-react";
import type { CityId } from "@/lib/cities";
import type { BookingInput } from "@/lib/showing-status";
import { formatSlotTime, formatTorontoDate } from "@/lib/timezone";
import type { SlotRecommendation, WeatherResponse } from "@/lib/types";
import { CityPicker } from "./city-picker";
import { ApiError, saveShowing } from "./planner-api";

type Selection = { date: string; start: SlotRecommendation["start"] };

type ShowingFormProps = {
  city: CityId;
  onCityChange: (city: CityId) => void;
  data?: WeatherResponse;
  forecastPending: boolean;
  selection?: Selection;
  onSelectionChange: (selection: Selection) => void;
  onSaved: () => void;
  addressInput: RefObject<HTMLInputElement | null>;
};

export function ShowingForm({
  city,
  onCityChange,
  data,
  forecastPending,
  selection,
  onSelectionChange,
  onSaved,
  addressInput,
}: ShowingFormProps) {
  const [address, setAddress] = useState("");
  const [agent, setAgent] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<{ message: string; error?: boolean; fields?: Record<string, string> }>();
  const submission = useRef<{ signature: string; requestId: string }>(null);
  const busy = useRef(false);

  const slots = data?.slots ?? [];
  const dates = Array.from(new Set(slots.map((slot) => slot.date))).sort();
  const date = selection && dates.includes(selection.date) ? selection.date : dates[0];
  const timeOptions = slots.filter((slot) => slot.date === date).sort((a, b) => a.start.localeCompare(b.start));
  const chosen = timeOptions.find((slot) => slot.start === selection?.start) ?? timeOptions[0];
  const ready = Boolean(chosen && data?.freshness === "fresh");
  const fields = notice?.fields;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!chosen || !ready || busy.current) return;

    busy.current = true;
    setSubmitting(true);
    setNotice(undefined);
    const values: Omit<BookingInput, "requestId"> = {
      cityId: city,
      propertyAddress: address.trim(),
      agentName: agent.trim(),
      date: chosen.date,
      slotStart: chosen.start,
    };
    const signature = JSON.stringify(values);

    try {
      if (submission.current?.signature !== signature) {
        submission.current = { signature, requestId: crypto.randomUUID() };
      }
      await saveShowing({ ...values, requestId: submission.current.requestId });
      submission.current = null;
      setAddress("");
      setAgent("");
      setNotice({ message: "Showing saved." });
      onSaved();
    } catch (error) {
      setNotice({
        message: error instanceof ApiError ? error.message : "Could not save the showing. Check your connection and try again.",
        error: true,
        fields: error instanceof ApiError ? error.fields : undefined,
      });
    } finally {
      busy.current = false;
      setSubmitting(false);
    }
  }

  function selectDate(date: string) {
    const firstSlot = slots.filter((slot) => slot.date === date).map((slot) => slot.start).sort()[0];
    if (firstSlot) onSelectionChange({ date, start: firstSlot });
  }

  return (
    <section id="plan-showing" className="surface showing-form" aria-labelledby="form-heading">
      <div className="section-heading">
        <div className="section-icon"><CalendarPlus size={20} aria-hidden="true" /></div>
        <div>
          <h2 id="form-heading">Plan a showing</h2>
          <p>Save a time and track its forecast.</p>
        </div>
      </div>
      <form className="grid gap-4" onSubmit={handleSubmit}>
        <div className="field">
          <label htmlFor="property-address">Property address</label>
          <input
            ref={addressInput}
            id="property-address"
            name="propertyAddress"
            placeholder="e.g. 24 Mapleview Lane"
            value={address}
            onChange={(event) => setAddress(event.currentTarget.value)}
            autoComplete="off"
            required
            disabled={submitting}
            aria-invalid={Boolean(fields?.propertyAddress)}
            aria-describedby={fields?.propertyAddress ? "address-error" : undefined}
          />
          {fields?.propertyAddress && <small id="address-error" className="field-error">{fields.propertyAddress}</small>}
        </div>
        <div className="field">
          <label htmlFor="agent-name">Agent name</label>
          <input
            id="agent-name"
            name="agentName"
            placeholder="e.g. Taylor Morgan"
            value={agent}
            onChange={(event) => setAgent(event.currentTarget.value)}
            autoComplete="off"
            required
            disabled={submitting}
            aria-invalid={Boolean(fields?.agentName)}
            aria-describedby={fields?.agentName ? "agent-error" : undefined}
          />
          {fields?.agentName && <small id="agent-error" className="field-error">{fields.agentName}</small>}
        </div>
        <CityPicker id="showing-city" label="Showing city" city={city} onChange={onCityChange} disabled={submitting} />
        <div className="form-schedule">
          <div className="field">
            <label htmlFor="showing-date">Date</label>
            <div className="select-wrap">
              <select
                id="showing-date"
                value={date ?? ""}
                required
                disabled={!dates.length || submitting}
                onChange={(event) => selectDate(event.currentTarget.value)}
              >
                {!dates.length && <option value="">No dates available</option>}
                {dates.map((date) => <option key={date} value={date}>{formatTorontoDate(date)}</option>)}
              </select>
              <ChevronDown className="select-arrow" size={16} aria-hidden="true" />
            </div>
            {fields?.date && <small className="field-error">{fields.date}</small>}
          </div>
          <div className="field">
            <label htmlFor="showing-time">Time slot <span className="label-note">· Toronto</span></label>
            <div className="select-wrap">
              <select
                id="showing-time"
                value={chosen?.start ?? ""}
                required
                disabled={!chosen || submitting}
                onChange={(event) => {
                  const slot = timeOptions.find((option) => option.start === event.currentTarget.value);
                  if (slot) onSelectionChange({ date: slot.date, start: slot.start });
                }}
              >
                {!chosen && <option value="">No times available</option>}
                {timeOptions.map((slot) => (
                  <option key={slot.start} value={slot.start}>{formatSlotTime(slot.start)} – {formatSlotTime(slot.end)}</option>
                ))}
              </select>
              <ChevronDown className="select-arrow" size={16} aria-hidden="true" />
            </div>
            {fields?.slotStart && <small className="field-error">{fields.slotStart}</small>}
          </div>
        </div>
        <button type="submit" disabled={!ready || submitting} className="button button-primary button-full">
          {submitting ? <LoaderCircle className="animate-spin" size={17} aria-hidden="true" /> : <CalendarPlus size={17} aria-hidden="true" />}
          {submitting ? "Saving showing…" : "Save showing"}
        </button>
        {!ready && (
          <p className="form-note" role="status">
            {forecastPending ? "Checking forecast availability…" : "A current forecast and available time slot are required to save."}
          </p>
        )}
        {notice && (
          <p className={`form-notice ${notice.error ? "form-notice-error" : "form-notice-success"}`} role={notice.error ? "alert" : "status"}>
            {notice.error ? <CircleAlert size={17} aria-hidden="true" /> : <Check size={17} aria-hidden="true" />}
            {notice.message}
          </p>
        )}
        <p className="public-notice"><Info size={16} aria-hidden="true" /> Shared demo. Use fictional addresses and names.</p>
      </form>
    </section>
  );
}
