import { useEffect, useEffectEvent, useId, useState } from "react";
import {
  MAX_SEARCH_RADIUS_KM,
  MAX_SEARCH_TEXT_LENGTH,
  MIN_SEARCH_RADIUS_KM,
  searchStrategies,
  type SearchFilters,
  type SearchStrategy,
} from "../../api/search";
import { causeLabels, causes, type Cause } from "../../causes";

const strategyLabels: Record<SearchStrategy, string> = {
  nearest: "Mais próximas",
  best_match: "Melhor match",
  cause_text: "Por causa ou nome",
};

const strategyHints: Record<SearchStrategy, string> = {
  nearest: "As instituições mais perto de você aparecem primeiro.",
  best_match: "Ordena pela combinação com o seu perfil: distância, causas preferidas e CNPJ.",
  cause_text: "Filtra pelas causas e pelo nome, das mais perto para as mais longe.",
};

const FIELD_LABEL_CLASS = "text-sm font-semibold text-slate-700";
const FOCUS_RING_CLASS =
  "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-sky-700";
const SEGMENT_CLASS =
  "flex-1 cursor-pointer rounded-md px-2 py-2 text-center text-sm text-slate-600 transition " +
  "duration-200 hover:text-slate-900 has-checked:bg-white has-checked:font-semibold has-checked:text-sky-900 " +
  `has-checked:shadow-sm ${FOCUS_RING_CLASS}`;
// A checked tag shows a ✓ with an empty alternative text, so screen readers only say the cause.
const TAG_CLASS =
  "cursor-pointer select-none rounded-full border border-slate-300 bg-white px-3 py-1 text-xs " +
  "transition-colors duration-200 " +
  "font-medium text-slate-700 hover:border-sky-500 has-checked:border-sky-700 " +
  "has-checked:bg-sky-700 has-checked:text-white has-checked:before:content-['✓_'_/_''] " +
  FOCUS_RING_CLASS;

// Dragging the slider passes many values; only the one it rests on is searched.
const RADIUS_COMMIT_DELAY_MS = 400;

// What the donor is changing, until it is applied. It follows the value again when the value
// changes elsewhere, such as the menu link opening the search without filters.
function useDraft<Value>(value: Value): [Value, (draft: Value) => void] {
  const [draft, setDraft] = useState({ from: value, current: value });
  const current = draft.from === value ? draft.current : value;
  return [
    current,
    (next) => {
      setDraft({ from: value, current: next });
    },
  ];
}

interface StrategyFieldProps {
  value: SearchStrategy;
  onChange: (strategy: SearchStrategy) => void;
}

function StrategyField({ value, onChange }: Readonly<StrategyFieldProps>) {
  return (
    <fieldset>
      <legend className="sr-only">Forma de busca</legend>
      <div className="flex gap-1 rounded-lg bg-slate-100 p-1">
        {searchStrategies.map((strategy) => (
          <label key={strategy} className={SEGMENT_CLASS}>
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
      <p className="mt-2 text-sm text-slate-600">{strategyHints[value]}</p>
    </fieldset>
  );
}

interface RadiusFieldProps {
  value: number;
  onCommit: (km: number) => void;
}

function RadiusField({ value, onCommit }: Readonly<RadiusFieldProps>) {
  const id = useId();
  const [km, setKm] = useDraft(value);
  // A new onCommit on each render of the page must not restart the wait.
  const commit = useEffectEvent(onCommit);

  useEffect(() => {
    if (km === value) return;
    const timer = setTimeout(() => {
      commit(km);
    }, RADIUS_COMMIT_DELAY_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [km, value]);

  return (
    <div className="flex items-center gap-3">
      <label htmlFor={id} className={`shrink-0 ${FIELD_LABEL_CLASS}`}>
        Distância máxima
      </label>
      <input
        id={id}
        type="range"
        min={MIN_SEARCH_RADIUS_KM}
        max={MAX_SEARCH_RADIUS_KM}
        step={1}
        value={km}
        aria-valuetext={`${String(km)} km`}
        onChange={(event) => {
          setKm(Number(event.target.value));
        }}
        className="min-w-0 flex-1 cursor-pointer accent-sky-700"
      />
      {/* The slider already tells its value to screen readers, through aria-valuetext. */}
      <span
        aria-hidden="true"
        className="w-16 shrink-0 rounded-md bg-slate-100 py-1 text-center text-sm font-semibold"
      >
        {km} km
      </span>
    </div>
  );
}

interface NameFieldProps {
  value: string;
  onSubmit: (q: string) => void;
}

function NameField({ value, onSubmit }: Readonly<NameFieldProps>) {
  const id = useId();
  const hintId = `${id}-hint`;
  const [text, setText] = useDraft(value);

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(text.trim());
      }}
    >
      <label htmlFor={id} className={`mb-1 block ${FIELD_LABEL_CLASS}`}>
        Nome da instituição
      </label>
      {/* One border around the field and the button, so focusing the field outlines both. */}
      <div className="group flex h-11 overflow-hidden rounded-lg border border-slate-400 transition-colors duration-200 focus-within:border-sky-700 focus-within:ring-1 focus-within:ring-sky-700">
        <input
          id={id}
          type="search"
          maxLength={MAX_SEARCH_TEXT_LENGTH}
          placeholder="Ex.: lar dos idosos"
          aria-describedby={hintId}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
          }}
          className="min-w-0 flex-1 px-3 outline-none"
        />
        <button
          type="submit"
          className="shrink-0 cursor-pointer border-l border-slate-400 bg-sky-300 px-5 font-bold text-sky-950 transition-colors duration-200 group-focus-within:border-sky-700 hover:bg-sky-400 focus-visible:ring-2 focus-visible:ring-sky-900 focus-visible:outline-none focus-visible:ring-inset"
        >
          Buscar
        </button>
      </div>
      <p id={hintId} className="mt-1 text-xs text-slate-500">
        Parte da razão social ou do nome fantasia, sem precisar de acento.
      </p>
    </form>
  );
}

interface CausesFieldProps {
  value: Cause[];
  onChange: (causes: Cause[]) => void;
}

function CausesField({ value, onChange }: Readonly<CausesFieldProps>) {
  function toggle(cause: Cause) {
    onChange(value.includes(cause) ? value.filter((each) => each !== cause) : [...value, cause]);
  }

  return (
    <fieldset>
      <legend className={`mb-2 ${FIELD_LABEL_CLASS}`}>Causas</legend>
      <div className="flex flex-wrap items-center gap-1.5">
        {causes.map((cause) => (
          <label key={cause} className={TAG_CLASS}>
            <input
              type="checkbox"
              checked={value.includes(cause)}
              onChange={() => {
                toggle(cause);
              }}
              className="sr-only"
            />
            {causeLabels[cause]}
          </label>
        ))}
        {value.length > 0 && (
          <button
            type="button"
            onClick={() => {
              onChange([]);
            }}
            className="ml-1 cursor-pointer text-xs font-semibold text-sky-800 underline"
          >
            Limpar causas
          </button>
        )}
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
      className="space-y-4 rounded-lg border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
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
      {filters.strategy === "cause_text" && (
        <div className="space-y-4 border-t border-slate-200 pt-4">
          <NameField
            value={filters.q}
            onSubmit={(q) => {
              onChange({ ...filters, q });
            }}
          />
          <CausesField
            value={filters.causes}
            onChange={(chosen) => {
              onChange({ ...filters, causes: chosen });
            }}
          />
        </div>
      )}
    </div>
  );
}
