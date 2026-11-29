import { useEffect, useState } from "react";
import {
  searchInstitutions,
  searchQueryOf,
  type SearchFilters,
  type SearchResult,
} from "../api/search";
import { withoutRepeated } from "../lists";

export type SearchState = { query: string } & (
  { results: SearchResult[]; page: number; hasMore: boolean } | { error: unknown }
);

interface MoreState {
  // Any newer state, even of the same filters, makes the next page stale.
  base: SearchState;
  loading: boolean;
  error: unknown;
}

export interface SearchView {
  // The last search that answered, maybe of older filters while loading.
  state: SearchState | null;
  loading: boolean;
  loadMore: () => void;
  loadingMore: boolean;
  moreError: unknown;
}

export function useInstitutionSearch(filters: SearchFilters): SearchView {
  // A search runs again only when what the API gets changes.
  const query = searchQueryOf(filters);
  const [state, setState] = useState<SearchState | null>(null);
  const [more, setMore] = useState<MoreState | null>(null);

  useEffect(() => {
    let active = true;
    searchInstitutions(query, 1)
      .then(({ results, has_more }) => {
        if (active) setState({ query, results, page: 1, hasMore: has_more });
      })
      .catch((error: unknown) => {
        if (active) setState({ query, error });
      });
    return () => {
      active = false;
    };
  }, [query]);

  function loadMore() {
    const base = state;
    if (base?.query !== query || !("results" in base)) return;
    const { results, page } = base;
    setMore({ base, loading: true, error: null });
    searchInstitutions(query, page + 1)
      .then((next) => {
        // Only onto the state it was asked for: the filters may have changed.
        setState((current) =>
          current === base
            ? {
                query,
                results: withoutRepeated(results, next.results),
                page: page + 1,
                hasMore: next.has_more,
              }
            : current,
        );
      })
      .catch((error: unknown) => {
        setMore((current) => (current?.base === base ? { base, loading: false, error } : current));
      });
  }

  // A next page asked for another state belongs to an older search.
  const moreOfQuery = more?.base === state ? more : null;
  return {
    state,
    // State left by older filters means the current ones are still loading.
    loading: state?.query !== query,
    loadMore,
    loadingMore: moreOfQuery?.loading ?? false,
    moreError: moreOfQuery?.error ?? null,
  };
}
