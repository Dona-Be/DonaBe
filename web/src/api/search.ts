import { causes as allCauses, type Cause } from "../causes";
import { get } from "./client";
import type { InstitutionType, InstitutionVerdict } from "./institutions";

// The limits and defaults of the search API.
export const MIN_SEARCH_RADIUS_KM = 1;
export const MAX_SEARCH_RADIUS_KM = 20;
export const DEFAULT_SEARCH_RADIUS_KM = 10;
export const MAX_SEARCH_TEXT_LENGTH = 200;
export const SEARCH_PAGE_SIZE = 20;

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

export interface SearchPage {
  results: SearchResult[];
  has_more: boolean;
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

// The page URL keeps the filters with the names of the API.
export function filtersFrom(params: URLSearchParams): SearchFilters {
  return {
    strategy: strategyFrom(params.get("strategy")),
    maxDistanceKm: radiusFrom(params.get("max_distance_km")),
    causes: causesFrom(params.getAll("causes")),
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

// The page keeps the causes and the name, but only cause_text sends them.
export function searchQueryOf(filters: SearchFilters): string {
  const sent = filters.strategy === "cause_text" ? filters : { ...filters, causes: [], q: "" };
  return searchParamsOf(sent).toString();
}

export async function searchInstitutions(query: string, page: number): Promise<SearchPage> {
  const response = await get<SearchPage | SearchResult[]>(
    `/institutions/search?${query}&page=${String(page)}`,
  );
  if (Array.isArray(response)) {
    return { results: response, has_more: response.length === SEARCH_PAGE_SIZE };
  }
  return response;
}
