import { useEffect, useId, useState } from "react";
import {
  MAX_SEARCH_RADIUS_KM,
  MIN_SEARCH_RADIUS_KM,
  searchStrategies,
  type SearchFilters,
  type SearchStrategy,
} from "../../api/search";

const strategyLabels: Record<SearchStrategy, string> = {
  nearest: "Mais próximas",
  best_match: "Melhor match",
  cause_text: "Por causa ou nome",
};

const STRATEGY_OPTION_CLASS =
  "cursor-pointer rounded-full border border-slate-500 px-4 py-2 has-checked:border-sky-700 " +
  "has-checked:bg-sky-100 has-checked:font-bold has-focus-visible:outline-2 " +
  "has-focus-visible:outline-sky-700";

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

interface StrategyFieldProps {
  value: SearchStrategy;
  onChange: (strategy: SearchStrategy) => void;
}

function StrategyField({ value, onChange }: Readonly<StrategyFieldProps>) {
  return (
    <fieldset>
      <legend className="mb-2 font-bold">Forma de busca</legend>
      <div className="flex flex-wrap gap-2">
        {searchStrategies.map((strategy) => (
          <label key={strategy} className={STRATEGY_OPTION_CLASS}>
            <input
              type="radio"
              name="strategy"
              value={strategy}
              checked={strategy === value}
              onChange={() => {
                onChange(strategy);
              }}
              className="sr-only"
            />
            {strategyLabels[strategy]}
          </label>
        ))}
      </div>
    </fieldset>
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
      className="space-y-6 rounded border border-slate-200 bg-white p-6"
    >
      <StrategyField
        value={filters.strategy}
        onChange={(strategy) => {
          onChange({ ...filters, strategy });
        }}
      />
      <RadiusField
        value={filters.maxDistanceKm}
        onCommit={(maxDistanceKm) => {
          onChange({ ...filters, maxDistanceKm });
        }}
      />
    </div>
  );
}
