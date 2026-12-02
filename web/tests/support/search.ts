import { screen, within } from "@testing-library/react";
import type { SearchResult } from "../../src/api/search";
import type { Answer, FakeApi, Reply, Routes } from "./fakeApi";
import { result } from "./fixtures";
import { asDonor } from "./people";
import { renderApp } from "./render";

export const SEARCH = "GET /api/institutions/search";
export const NEAREST = "strategy=nearest&max_distance_km=10&page=1";
export const CAUSE_TEXT = "strategy=cause_text&max_distance_km=10";
export const ANIMALS = result(1, "Amigos dos Animais");

export function found(results: SearchResult[], hasMore = false): Answer {
  return { status: 200, body: { results, has_more: hasMore } };
}

export function numbered(first: number, last: number): SearchResult[] {
  return Array.from({ length: last - first + 1 }, (_, index) =>
    result(first + index, `Instituição ${String(first + index)}`),
  );
}

export function openSearch(search: Reply, path = "/buscar", routes: Routes = {}) {
  return renderApp(path, asDonor(), { [SEARCH]: search, ...routes });
}

// the queries of the searches that went out, in order
export function asked(api: FakeApi): string[] {
  return api
    .requests()
    .filter(({ key }) => key === SEARCH)
    .map(({ query }) => query.toString());
}

export const slider = () =>
  screen.getByRole<HTMLInputElement>("slider", { name: "Distância máxima" });
export const strategy = (name: string) => screen.getByRole<HTMLInputElement>("radio", { name });
export const cause = (name: string) => screen.getByRole<HTMLInputElement>("checkbox", { name });
export const nameField = () =>
  screen.getByRole<HTMLInputElement>("searchbox", { name: "Nome da instituição" });

export function ticked(): string[] {
  return screen
    .queryAllByRole<HTMLInputElement>("checkbox", { checked: true })
    .map(({ labels }) => labels?.[0]?.textContent ?? "");
}

export function names(): string[] {
  const list = within(screen.getByRole("list", { name: "Instituições encontradas" }));
  return list.getAllByRole("heading").map(({ textContent }) => textContent);
}
