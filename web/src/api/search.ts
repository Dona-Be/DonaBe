import { causes as allCauses, type Cause } from "../causes";
import { get } from "./client";
import type { InstitutionType, InstitutionVerdict } from "./institutions";

// The API accepts a radius up to 20 km and searches 10 km when none is given.
export const MIN_SEARCH_RADIUS_KM = 1;
export const MAX_SEARCH_RADIUS_KM = 20;
export const DEFAULT_SEARCH_RADIUS_KM = 10;
// The API answers 20 institutions per page and takes up to 200 characters of name.
export const SEARCH_PAGE_SIZE = 20;
export const MAX_SEARCH_TEXT_LENGTH = 200;

export const searchStrategies = ["nearest", "best_match", "cause_text"] as const;
export type SearchStrategy = (typeof searchStrategies)[number];
export const DEFAULT_SEARCH_STRATEGY: SearchStrategy = "nearest";

export interface SearchFilters {
  strategy: SearchStrategy;
  maxDistanceKm: number;
  causes: Cause[];
  q: string;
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

function causesFrom(texts: string[]): Cause[] {
  // In the order of the list, so the same causes always make the same search.
  return allCauses.filter((cause) => texts.includes(cause));
}

function strategyFrom(text: string | null): SearchStrategy {
  return searchStrategies.find((strategy) => strategy === text) ?? DEFAULT_SEARCH_STRATEGY;
}

// The page keeps the filters in its URL with the names of the API, so both share these two.
export function filtersFrom(params: URLSearchParams): SearchFilters {
  return {
    strategy: strategyFrom(params.get("strategy")),
    maxDistanceKm: radiusFrom(params.get("max_distance_km")),
    causes: causesFrom(params.getAll("causes")),
    // A longer text would be refused by the API with a 422, which the page reads as no location.
    q: (params.get("q") ?? "").trim().slice(0, MAX_SEARCH_TEXT_LENGTH),
  };
}

export function searchParamsOf(filters: SearchFilters): URLSearchParams {
  const params = new URLSearchParams({
    strategy: filters.strategy,
    max_distance_km: String(filters.maxDistanceKm),
  });
  for (const cause of filters.causes) params.append("causes", cause);
  if (filters.q) params.set("q", filters.q);
  return params;
}

// The page keeps the causes and the name in other strategies, but only cause_text uses them.
export function apiFiltersOf(filters: SearchFilters): SearchFilters {
  if (filters.strategy === "cause_text") return filters;
  return { ...filters, causes: [], q: "" };
}

export function searchInstitutions(filters: SearchFilters, page: number): Promise<SearchResult[]> {
  const params = searchParamsOf(apiFiltersOf(filters));
  params.set("page", String(page));
  return get<SearchResult[]>(`/institutions/search?${params.toString()}`);
}
