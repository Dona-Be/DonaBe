import { Link } from "react-router";
import { INVALID_DATA_MESSAGE } from "../../api/client";
import { MAX_SEARCH_RADIUS_KM, type SearchFilters, type SearchResult } from "../../api/search";
import { FriendlyError, friendlyMessage } from "../../errors";
import type { SearchState, SearchView } from "../../hooks/useInstitutionSearch";
import { routes } from "../../routes";
import { SecondaryButton } from "../Button";
import { ErrorMessage } from "../ErrorMessage";
import { ResultCard } from "./ResultCard";

const UNPROCESSABLE = 422;
const BOX_CLASS = "rounded-lg border border-slate-200 bg-white p-8 text-center";

function SearchError({ error }: Readonly<{ error: unknown }>) {
  // The API refuses a donor without location with a 422 that explains it, unlike a 422 of data.
  const needsLocation =
    error instanceof FriendlyError &&
    error.httpStatus === UNPROCESSABLE &&
    error.message !== INVALID_DATA_MESSAGE;

  return (
    <div className="space-y-2">
      <ErrorMessage message={friendlyMessage(error)} />
      {needsLocation && (
        <Link to={routes.profile} className="font-semibold text-sky-800 underline">
          Ir para o meu perfil
        </Link>
      )}
    </div>
  );
}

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

type FoundState = SearchState & { results: SearchResult[]; hasMore: boolean };

function hasResults(state: SearchState | null): state is FoundState {
  return state !== null && "results" in state && state.results.length > 0;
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

  // While new filters load, the institutions found before stay, dimmed, so the page does not jump.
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
  if ("error" in state) return <SearchError error={state.error} />;
  return <FoundResults state={state} view={view} filters={filters} />;
}
