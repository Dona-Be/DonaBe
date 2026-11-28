import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DONOR, INSTITUTION, MANAGER_SESSION, mockFetch, renderApp, requestsMade } from "./helpers";

const DONOR_SESSION = { "GET /api/profiles/me": { body: DONOR } };
const NO_LOCATION = "Informe seu CEP no perfil para buscar instituições perto de você.";
const RESULT = {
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

function search(km = 10, strategy = "nearest"): string {
  return `GET /api/institutions/search?strategy=${strategy}&max_distance_km=${String(km)}&page=1`;
}

function strategy(name: string): HTMLInputElement {
  return screen.getByRole("radio", { name });
}

function names(): string[] {
  const list = within(screen.getByRole("list", { name: "Instituições encontradas" }));
  return list.getAllByRole("heading").map((heading) => heading.textContent);
}

// Answers the searches of the radius with the given promise, and the rest as mockFetch does.
function answerSearch(km: number, answer: () => Promise<Response>) {
  const fetchMock = vi.mocked(fetch);
  const original = fetchMock.getMockImplementation();
  fetchMock.mockImplementation(async (input, options) => {
    const url = input instanceof Request ? input.url : input.toString();
    if (url.endsWith(`max_distance_km=${String(km)}&page=1`)) return answer();
    if (!original) throw new Error("mockFetch first");
    return original(input, options);
  });
}

function slider(): HTMLInputElement {
  return screen.getByRole("slider", { name: "Distância máxima" });
}

describe("InstitutionSearch", () => {
  it("shows a donor the nearest institutions in cards", async () => {
    const others = [
      { ...RESULT, id: 2, trade_name: null, legal_name: "LAR DOS IDOSOS", causes: [] },
      { ...RESULT, id: 3, trade_name: "Casa Azul", verdict: "likely_charity", distance_km: 3.24 },
    ];
    const fetchMock = mockFetch({
      ...DONOR_SESSION,
      [search()]: {
        body: [
          RESULT,
          { ...others[0], open_needs_count: 1 },
          { ...others[1], open_needs_count: 0 },
        ],
      },
    });

    renderApp("/buscar");

    expect(await screen.findByRole("heading", { name: "Amigos dos Animais" })).toBeTruthy();
    expect(names()).toEqual(["Amigos dos Animais", "LAR DOS IDOSOS", "Casa Azul"]);
    const card = within(screen.getAllByRole("article")[0]);
    expect(card.getByRole("link", { name: "Amigos dos Animais" }).getAttribute("href")).toBe(
      "/instituicoes/1",
    );
    expect(card.getByText("Associação a 490 m de você")).toBeTruthy();
    expect(card.getByText("CNPJ verificado")).toBeTruthy();
    expect(card.getByText("Organização sem fins lucrativos")).toBeTruthy();
    const causes = card.getAllByRole("listitem").map((cause) => cause.textContent);
    expect(causes).toEqual(["Animais", "Meio ambiente"]);
    expect(card.getByText("3 necessidades abertas")).toBeTruthy();
    expect(screen.getByText("1 necessidade aberta")).toBeTruthy();
    expect(screen.getByText("Nenhuma necessidade aberta")).toBeTruthy();
    expect(screen.getByText("Associação a 3,2 km de você")).toBeTruthy();
    expect(screen.getByText("Provável instituição beneficente")).toBeTruthy();
    expect(slider().value).toBe("10");
    expect(screen.getByText("10 km")).toBeTruthy();
    expect(requestsMade(fetchMock)).toContain(search());
  });

  it("opens the page of the institution from its card", async () => {
    mockFetch({
      ...DONOR_SESSION,
      [search()]: { body: [RESULT] },
      "GET /api/institutions/1": { body: { ...INSTITUTION, open_needs: [] } },
    });
    const user = renderApp("/buscar");

    await user.click(await screen.findByRole("link", { name: "Amigos dos Animais" }));

    expect(await screen.findByRole("heading", { name: "Aacd Ibirapuera" })).toBeTruthy();
  });

  it("searches again with the radius the slider rests on", async () => {
    const fetchMock = mockFetch({
      ...DONOR_SESSION,
      [search()]: { body: [RESULT] },
      [search(5)]: { body: [{ ...RESULT, trade_name: "Mais Perto" }] },
    });
    renderApp("/buscar");
    await screen.findByRole("heading", { name: "Amigos dos Animais" });

    fireEvent.change(slider(), { target: { value: "7" } });
    fireEvent.change(slider(), { target: { value: "5" } });

    expect(screen.getByText("5 km")).toBeTruthy();
    expect(await screen.findByRole("heading", { name: "Mais Perto" })).toBeTruthy();
    const searches = requestsMade(fetchMock).filter((request) => request.includes("/search"));
    expect(searches).toEqual([search(), search(5)]);
  });

  it("reads the radius from the address", async () => {
    mockFetch({ ...DONOR_SESSION, [search(3)]: { body: [RESULT] } });

    renderApp("/buscar?max_distance_km=3");

    expect(await screen.findByRole("heading", { name: "Amigos dos Animais" })).toBeTruthy();
    expect(slider().value).toBe("3");
  });

  it.each(["0", "21", "2.5", "abc"])("ignores the radius %s in the address", async (km) => {
    mockFetch({ ...DONOR_SESSION, [search()]: { body: [RESULT] } });

    renderApp(`/buscar?max_distance_km=${km}`);

    expect(await screen.findByRole("heading", { name: "Amigos dos Animais" })).toBeTruthy();
    expect(slider().value).toBe("10");
  });

  it("searches the best match and explains the score", async () => {
    const reasons = ["Fica a até 2 km de você", "Atende sua causa: Animais"];
    const fetchMock = mockFetch({
      ...DONOR_SESSION,
      [search()]: { body: [RESULT] },
      [search(10, "best_match")]: {
        body: [{ ...RESULT, score: 45, match_reasons: reasons }],
      },
    });
    const user = renderApp("/buscar");
    await screen.findByRole("heading", { name: "Amigos dos Animais" });
    expect(strategy("Mais próximas").checked).toBe(true);
    expect(screen.queryByText(/pontos$/)).toBeNull();

    await user.click(strategy("Melhor match"));

    expect(await screen.findByText("45 pontos")).toBeTruthy();
    const listed = within(screen.getByRole("list", { name: "Motivos da pontuação" }));
    expect(listed.getAllByRole("listitem").map((reason) => reason.textContent)).toEqual(reasons);
    expect(strategy("Melhor match").checked).toBe(true);
    expect(requestsMade(fetchMock)).toContain(search(10, "best_match"));
  });

  it("keeps the radius when the strategy changes", async () => {
    const fetchMock = mockFetch({
      ...DONOR_SESSION,
      [search(3)]: { body: [RESULT] },
      [search(3, "cause_text")]: { body: [{ ...RESULT, trade_name: "Por Causa" }] },
    });
    const user = renderApp("/buscar?max_distance_km=3");
    await screen.findByRole("heading", { name: "Amigos dos Animais" });

    await user.click(strategy("Por causa ou nome"));

    expect(await screen.findByRole("heading", { name: "Por Causa" })).toBeTruthy();
    expect(slider().value).toBe("3");
    expect(requestsMade(fetchMock)).toContain(search(3, "cause_text"));
  });

  it("reads the strategy from the address", async () => {
    mockFetch({
      ...DONOR_SESSION,
      [search(10, "best_match")]: { body: [{ ...RESULT, score: 20, match_reasons: [] }] },
    });

    renderApp("/buscar?strategy=best_match");

    expect(await screen.findByText("20 pontos")).toBeTruthy();
    expect(strategy("Melhor match").checked).toBe(true);
  });

  it("ignores an unknown strategy in the address", async () => {
    mockFetch({ ...DONOR_SESSION, [search()]: { body: [RESULT] } });

    renderApp("/buscar?strategy=unknown");

    expect(await screen.findByRole("heading", { name: "Amigos dos Animais" })).toBeTruthy();
    expect(strategy("Mais próximas").checked).toBe(true);
  });

  it("shows that it is loading and then that nothing was found", async () => {
    mockFetch({ ...DONOR_SESSION, [search()]: { body: [] } });

    renderApp("/buscar");

    expect(await screen.findByText("Buscando instituições…")).toBeTruthy();
    expect(
      await screen.findByText(
        "Nenhuma instituição encontrada em até 10 km. Tente aumentar a distância.",
      ),
    ).toBeTruthy();
  });

  it("sends a donor without location to the profile", async () => {
    mockFetch({ ...DONOR_SESSION, [search()]: { status: 422, body: { detail: NO_LOCATION } } });

    renderApp("/buscar");

    expect((await screen.findByRole("alert")).textContent).toBe(NO_LOCATION);
    expect(screen.getByRole("link", { name: "Ir para o meu perfil" }).getAttribute("href")).toBe(
      "/perfil",
    );
  });

  it("shows other errors without the profile link", async () => {
    mockFetch({ ...DONOR_SESSION, [search()]: { status: 500, body: {} } });

    renderApp("/buscar");

    expect((await screen.findByRole("alert")).textContent).toBe(
      "O servidor não conseguiu concluir a operação. Tente novamente.",
    );
    expect(screen.queryByRole("link", { name: "Ir para o meu perfil" })).toBeNull();
  });

  it("keeps the newest search when an older answer arrives late", async () => {
    let answerFirst: (response: Response) => void = () => undefined;
    const late = new Promise<Response>((resolve) => {
      answerFirst = resolve;
    });
    mockFetch({ ...DONOR_SESSION, [search(5)]: { body: [{ ...RESULT, trade_name: "Nova" }] } });
    answerSearch(10, () => late);
    renderApp("/buscar");
    await screen.findByText("Buscando instituições…");

    fireEvent.change(slider(), { target: { value: "5" } });
    expect(await screen.findByRole("heading", { name: "Nova" })).toBeTruthy();
    answerFirst(Response.json([{ ...RESULT, trade_name: "Antiga" }]));
    await late;

    expect(names()).toEqual(["Nova"]);
  });

  it("shows the network error", async () => {
    mockFetch(DONOR_SESSION);
    answerSearch(10, () => Promise.reject(new TypeError("Failed to fetch")));

    renderApp("/buscar");

    expect((await screen.findByRole("alert")).textContent).toBe(
      "Não foi possível falar com o servidor. Verifique sua conexão.",
    );
  });

  it("shows the search link only to donors", async () => {
    mockFetch({ ...DONOR_SESSION, [search()]: { body: [] } });
    renderApp("/");

    expect(await screen.findByRole("link", { name: "Buscar instituições" })).toBeTruthy();
  });

  it("sends a manager back to the start", async () => {
    mockFetch(MANAGER_SESSION);

    renderApp("/buscar");

    expect(await screen.findByRole("heading", { name: /^Olá/ })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Buscar instituições" })).toBeNull();
  });
});
