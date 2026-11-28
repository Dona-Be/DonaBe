import { useEffect, useState } from "react";
import {
  apiFiltersOf,
  filtersFrom,
  searchInstitutions,
  searchParamsOf,
  type SearchFilters,
  type SearchResult,
} from "../api/search";

export type SearchState = { query: string } & ({ results: SearchResult[] } | { error: unknown });

export interface SearchView {
  // The state of the last search that answered, which may be of older filters while loading.
  state: SearchState | null;
  loading: boolean;
}

export function useInstitutionSearch(filters: SearchFilters): SearchView {
  const query = searchParamsOf(apiFiltersOf(filters)).toString();
  const [state, setState] = useState<SearchState | null>(null);

  useEffect(() => {
    let active = true;
    // Rebuilt from the query, so the search runs again only when what the API gets changes.
    searchInstitutions(filtersFrom(new URLSearchParams(query)), 1)
      .then((results) => {
        if (active) setState({ query, results });
      })
      .catch((error: unknown) => {
        if (active) setState({ query, error });
      });
    return () => {
      active = false;
    };
  }, [query]);

  // A state left by older filters means the current ones are still loading.
  return { state, loading: state?.query !== query };
}
