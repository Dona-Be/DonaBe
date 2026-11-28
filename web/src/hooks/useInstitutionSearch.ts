import { useEffect, useState } from "react";
import {
  apiFiltersOf,
  filtersFrom,
  SEARCH_PAGE_SIZE,
  searchInstitutions,
  searchParamsOf,
  type SearchFilters,
  type SearchResult,
} from "../api/search";

export type SearchState = { query: string } & (
  { results: SearchResult[]; page: number; hasMore: boolean } | { error: unknown }
);

interface MoreState {
  // The state the next page extends: any newer state, even of the same filters, makes it stale.
  base: SearchState;
  loading: boolean;
  error: unknown;
}

export interface SearchView {
  // The state of the last search that answered, which may be of older filters while loading.
  state: SearchState | null;
  loading: boolean;
  loadMore: () => void;
  loadingMore: boolean;
  moreError: unknown;
}

function pageOf(
  query: string,
  results: SearchResult[],
  page: number,
  lastPage: SearchResult[],
): SearchState {
  // A full last page means there may be more; the API has no total, to skip a COUNT (#22 D5).
  return { query, results, page, hasMore: lastPage.length === SEARCH_PAGE_SIZE };
}

function withoutRepeated(current: SearchResult[], next: SearchResult[]): SearchResult[] {
  // An institution registered between two pages pushes the others to the next page.
  const known = new Set(current.map(({ id }) => id));
  return [...current, ...next.filter(({ id }) => !known.has(id))];
}

// Rebuilt from the query, so a search runs again only when what the API gets changes.
function fetchPage(query: string, page: number): Promise<SearchResult[]> {
  return searchInstitutions(filtersFrom(new URLSearchParams(query)), page);
}

export function useInstitutionSearch(filters: SearchFilters): SearchView {
  const query = searchParamsOf(apiFiltersOf(filters)).toString();
  const [state, setState] = useState<SearchState | null>(null);
  const [more, setMore] = useState<MoreState | null>(null);

  useEffect(() => {
    let active = true;
    fetchPage(query, 1)
      .then((results) => {
        if (active) setState(pageOf(query, results, 1, results));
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
    fetchPage(query, page + 1)
      .then((next) => {
        // Only onto the state it was asked for, so filters changed and changed back start over.
        setState((current) =>
          current === base
            ? pageOf(query, withoutRepeated(results, next), page + 1, next)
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
