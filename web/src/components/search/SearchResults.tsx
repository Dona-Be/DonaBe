import { Link } from "react-router";
import type { SearchResult } from "../../api/search";
import { FriendlyError, friendlyMessage } from "../../errors";
import type { SearchState } from "../../hooks/useInstitutionSearch";
import { routes } from "../../routes";
import { ErrorMessage } from "../ErrorMessage";
import { ResultCard } from "./ResultCard";

const UNPROCESSABLE = 422;

function SearchError({ error }: Readonly<{ error: unknown }>) {
  // The page only sends valid filters, so a 422 means the donor has no location yet.
  const needsLocation = error instanceof FriendlyError && error.httpStatus === UNPROCESSABLE;

  return (
    <div className="space-y-2">
      <ErrorMessage message={friendlyMessage(error)} />
      {needsLocation && (
        <Link to={routes.profile} className="text-sky-800 underline">
          Ir para o meu perfil
        </Link>
      )}
    </div>
  );
}

function ResultList({
  results,
  maxDistanceKm,
}: Readonly<{ results: SearchResult[]; maxDistanceKm: number }>) {
  if (results.length === 0) {
    return (
      <p className="rounded border border-slate-200 bg-white p-6 text-slate-600">
        Nenhuma instituição encontrada em até {maxDistanceKm} km. Tente aumentar a distância.
      </p>
    );
  }

  return (
    <ul aria-label="Instituições encontradas" className="space-y-4">
      {results.map((result) => (
        <ResultCard key={result.id} result={result} />
      ))}
    </ul>
  );
}

interface SearchResultsProps {
  search: SearchState | null;
  maxDistanceKm: number;
}

export function SearchResults({ search, maxDistanceKm }: Readonly<SearchResultsProps>) {
  if (!search) return <output className="block">Buscando instituições…</output>;
  if ("error" in search) return <SearchError error={search.error} />;
  return <ResultList results={search.results} maxDistanceKm={maxDistanceKm} />;
}
