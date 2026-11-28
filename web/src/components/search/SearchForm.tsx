import { useEffect, useId, useState } from "react";
import { MAX_SEARCH_RADIUS_KM, MIN_SEARCH_RADIUS_KM, type SearchFilters } from "../../api/search";

// Dragging the slider passes many values; only the one it rests on is searched.
const RADIUS_COMMIT_DELAY_MS = 400;

interface RadiusFieldProps {
  value: number;
  onCommit: (km: number) => void;
}

function RadiusField({ value, onCommit }: Readonly<RadiusFieldProps>) {
  const id = useId();
  // The draft follows the value again when the value changes, such as going back in history.
  const [draft, setDraft] = useState({ from: value, km: value });
  const km = draft.from === value ? draft.km : value;

  useEffect(() => {
    if (km === value) return;
    const timer = setTimeout(() => {
      onCommit(km);
    }, RADIUS_COMMIT_DELAY_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [km, value, onCommit]);

  return (
    <div>
      <label htmlFor={id} className="mb-2 block font-bold">
        Distância máxima
      </label>
      <div className="flex items-center gap-4">
        <input
          id={id}
          type="range"
          min={MIN_SEARCH_RADIUS_KM}
          max={MAX_SEARCH_RADIUS_KM}
          step={1}
          value={km}
          aria-valuetext={`${String(km)} km`}
          onChange={(event) => {
            setDraft({ from: value, km: Number(event.target.value) });
          }}
          className="w-full accent-sky-700"
        />
        <output htmlFor={id} className="w-14 shrink-0 text-right font-semibold">
          {km} km
        </output>
      </div>
    </div>
  );
}

interface SearchFormProps {
  filters: SearchFilters;
  onChange: (filters: SearchFilters) => void;
}

export function SearchForm({ filters, onChange }: Readonly<SearchFormProps>) {
  return (
    <div
      role="search"
      aria-label="Filtros da busca"
      className="rounded border border-slate-200 bg-white p-6"
    >
      <RadiusField
        value={filters.maxDistanceKm}
        onCommit={(maxDistanceKm) => {
          onChange({ ...filters, maxDistanceKm });
        }}
      />
    </div>
  );
}
