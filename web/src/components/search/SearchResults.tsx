import { MAX_SEARCH_RADIUS_KM, type SearchFilters, type SearchResult } from "../../api/search";
import { friendlyMessage } from "../../errors";
import type { SearchState, SearchView } from "../../hooks/useInstitutionSearch";
import { SecondaryButton } from "../Button";
import { ErrorMessage } from "../ErrorMessage";
import { ResultCard } from "./ResultCard";

const BOX_CLASS = "rounded-lg border border-slate-200 bg-white p-8 text-center";

function emptyHint(filters: SearchFilters): string {
  const canGrow = filters.maxDistanceKm < MAX_SEARCH_RADIUS_KM;
  if (filters.strategy === "cause_text") {
    return canGrow
      ? "Tente aumentar a distância ou mudar as causas e o nome."
      : "Tente mudar as causas e o nome.";
  }
  return canGrow
    ? "Tente aumentar a distância."
    : "Ainda não há instituições cadastradas por perto.";
}

function ResultList({
  results,
  filters,
}: Readonly<{ results: SearchResult[]; filters: SearchFilters }>) {
  if (results.length === 0) {
    return (
      <div className={`${BOX_CLASS} border-dashed`}>
        <p className="font-semibold text-slate-800">
          Nenhuma instituição encontrada em até {filters.maxDistanceKm} km.
        </p>
        <p className="mt-1 text-sm text-slate-600">{emptyHint(filters)}</p>
      </div>
    );
  }

  return (
    <ul aria-label="Instituições encontradas" className="space-y-3">
      {results.map((result) => (
        <ResultCard key={result.id} result={result} />
      ))}
    </ul>
  );
}

function hasResults(state: SearchState): boolean {
  return "results" in state && state.results.length > 0;
}

function LoadMore({ view }: Readonly<{ view: SearchView }>) {
  return (
    <div className="mt-4 flex flex-col items-center gap-2">
      {view.moreError !== null && <ErrorMessage message={friendlyMessage(view.moreError)} />}
      <SecondaryButton disabled={view.loadingMore} onClick={view.loadMore}>
        {view.loadingMore ? "Carregando…" : "Carregar mais"}
      </SecondaryButton>
    </div>
  );
}

interface FoundResultsProps {
  state: Extract<SearchState, { results: SearchResult[] }>;
  view: SearchView;
  filters: SearchFilters;
}

function FoundResults({ state, view, filters }: Readonly<FoundResultsProps>) {
  const { loading } = view;

  // Older results stay, dimmed, so the page does not jump while loading.
  return (
    <div
      aria-busy={loading}
      className={`transition-opacity duration-200 ${loading ? "opacity-50" : ""}`}
    >
      <ResultList results={state.results} filters={filters} />
      {loading && <output className="sr-only">Buscando instituições…</output>}
      {!loading && state.hasMore && <LoadMore view={view} />}
    </div>
  );
}

interface SearchResultsProps {
  view: SearchView;
  filters: SearchFilters;
}

export function SearchResults({ view, filters }: Readonly<SearchResultsProps>) {
  const { state, loading } = view;
  if (!state || (loading && !hasResults(state))) {
    return <output className={`block text-slate-500 ${BOX_CLASS}`}>Buscando instituições…</output>;
  }
  if ("error" in state) return <ErrorMessage message={friendlyMessage(state.error)} />;
  return <FoundResults state={state} view={view} filters={filters} />;
}
