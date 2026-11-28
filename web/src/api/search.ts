import type { Cause } from "../causes";
import { get } from "./client";
import type { InstitutionType, InstitutionVerdict } from "./institutions";

// The API accepts a radius up to 20 km and searches 10 km when none is given.
export const MIN_SEARCH_RADIUS_KM = 1;
export const MAX_SEARCH_RADIUS_KM = 20;
export const DEFAULT_SEARCH_RADIUS_KM = 10;
// The API answers 20 institutions per page.
export const SEARCH_PAGE_SIZE = 20;

export interface SearchFilters {
  maxDistanceKm: number;
}

export interface SearchResult {
  id: number;
  type: InstitutionType;
  legal_name: string;
  trade_name: string | null;
  causes: Cause[];
  verdict: InstitutionVerdict;
  distance_km: number;
  score: number | null;
  match_reasons: string[];
  open_needs_count: number;
}

function radiusFrom(text: string | null): number {
  const km = Number(text ?? "");
  const valid = Number.isInteger(km) && km >= MIN_SEARCH_RADIUS_KM && km <= MAX_SEARCH_RADIUS_KM;
  return valid ? km : DEFAULT_SEARCH_RADIUS_KM;
}

// The page keeps the filters in its URL with the names of the API, so both share these two.
export function filtersFrom(params: URLSearchParams): SearchFilters {
  return { maxDistanceKm: radiusFrom(params.get("max_distance_km")) };
}

export function searchParamsOf(filters: SearchFilters): URLSearchParams {
  return new URLSearchParams({ max_distance_km: String(filters.maxDistanceKm) });
}

export function searchInstitutions(query: string, page: number): Promise<SearchResult[]> {
  const params = new URLSearchParams(query);
  params.set("page", String(page));
  return get<SearchResult[]>(`/institutions/search?${params.toString()}`);
}
