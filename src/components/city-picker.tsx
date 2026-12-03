import { ChevronDown, MapPin } from "lucide-react";
import { CITIES, CITY_IDS, type CityId } from "@/lib/cities";

type CityPickerProps = {
  id: string;
  label: string;
  city: CityId;
  onChange: (city: CityId) => void;
  disabled?: boolean;
  locationIcon?: boolean;
};

export function CityPicker({ id, label, city, onChange, disabled, locationIcon }: CityPickerProps) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className={locationIcon ? "select-wrap select-location" : "select-wrap"}>
        {locationIcon && <MapPin className="select-pin" size={18} aria-hidden="true" />}
        <select id={id} value={city} onChange={(event) => onChange(event.currentTarget.value as CityId)} disabled={disabled}>
          {CITY_IDS.map((id) => <option key={id} value={id}>{CITIES[id].name}</option>)}
        </select>
        <ChevronDown className="select-arrow" size={17} aria-hidden="true" />
      </div>
    </div>
  );
}
