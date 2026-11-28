import { useEffect, useState } from "react";
import {
  searchInstitutions,
  searchParamsOf,
  type SearchFilters,
  type SearchResult,
} from "../api/search";

export type SearchState = { query: string } & ({ results: SearchResult[] } | { error: unknown });

// null while the search of the current filters is loading.
export function useInstitutionSearch(filters: SearchFilters): SearchState | null {
  const query = searchParamsOf(filters).toString();
  const [state, setState] = useState<SearchState | null>(null);

  useEffect(() => {
    let active = true;
    searchInstitutions(query, 1)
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
  return state?.query === query ? state : null;
}
