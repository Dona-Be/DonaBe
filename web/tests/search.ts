import { act, screen, within } from "@testing-library/react";
import { vi } from "vitest";
import { requestKey } from "./helpers";

export const NO_LOCATION = "Informe seu CEP no perfil para buscar instituições perto de você.";
export const RESULT = {
  id: 1,
  type: "association",
  legal_name: "ASSOCIACAO AMIGOS DOS ANIMAIS",
  trade_name: "Amigos dos Animais",
  causes: ["animals", "environment"],
  verdict: "nonprofit",
  distance_km: 0.487,
  score: null,
  match_reasons: [],
  open_needs_count: 3,
};

export function found(results: unknown[], hasMore = false) {
  return { results, has_more: hasMore };
}

export function search(km = 10, strategy = "nearest", filters = ""): string {
  const query = `strategy=${strategy}&max_distance_km=${String(km)}${filters}`;
  return `GET /api/institutions/search?${query}&page=1`;
}

export function nameField(): HTMLInputElement {
  return screen.getByRole("searchbox", { name: "Nome da instituição" });
}

export function cause(name: string): HTMLInputElement {
  return screen.getByRole("checkbox", { name });
}

export function strategy(name: string): HTMLInputElement {
  return screen.getByRole("radio", { name });
}

export function names(): string[] {
  const list = within(screen.getByRole("list", { name: "Instituições encontradas" }));
  return list.getAllByRole("heading").map((heading) => heading.textContent);
}

export function numbered(first: number, last: number) {
  return Array.from({ length: last - first + 1 }, (_, index) => ({
    ...RESULT,
    id: first + index,
    trade_name: `Instituição ${String(first + index)}`,
  }));
}

export function secondPage(request: string): string {
  return request.replace("&page=1", "&page=2");
}

// Lets a late answer reach the page, to check it changed nothing.
export async function settled() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
}

// Answers the request with the given promise, and the rest as mockFetch does.
export function answerRequest(request: string, answer: () => Promise<Response>) {
  const fetchMock = vi.mocked(fetch);
  const original = fetchMock.getMockImplementation();
  fetchMock.mockImplementation(async (input, options) => {
    if (requestKey(input, options) === request) return answer();
    if (!original) throw new Error("mockFetch first");
    return original(input, options);
  });
}

export function slider(): HTMLInputElement {
  return screen.getByRole("slider", { name: "Distância máxima" });
}
