import { act, fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  DONOR_SESSION,
  INSTITUTION,
  MANAGER_SESSION,
  mockFetch,
  renderApp,
  requestsMade,
} from "./helpers";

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

function search(km = 10, strategy = "nearest", filters = ""): string {
  const query = `strategy=${strategy}&max_distance_km=${String(km)}${filters}`;
  return `GET /api/institutions/search?${query}&page=1`;
}

function nameField(): HTMLInputElement {
  return screen.getByRole("searchbox", { name: "Nome da instituição" });
}

function cause(name: string): HTMLInputElement {
  return screen.getByRole("checkbox", { name });
}

function strategy(name: string): HTMLInputElement {
  return screen.getByRole("radio", { name });
}

function names(): string[] {
  const list = within(screen.getByRole("list", { name: "Instituições encontradas" }));
  return list.getAllByRole("heading").map((heading) => heading.textContent);
}

function numbered(first: number, last: number) {
  return Array.from({ length: last - first + 1 }, (_, index) => ({
    ...RESULT,
    id: first + index,
    trade_name: `Instituição ${String(first + index)}`,
  }));
}

function secondPage(request: string): string {
  return request.replace("&page=1", "&page=2");
}

// Lets a late answer reach the page, to check it changed nothing.
async function settled() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
}

// Answers the request with the given promise, and the rest as mockFetch does.
function answerRequest(request: string, answer: () => Promise<Response>) {
  const fetchMock = vi.mocked(fetch);
  const original = fetchMock.getMockImplementation();
  fetchMock.mockImplementation(async (input, options) => {
    const url = input instanceof Request ? input.url : input.toString();
    if (`${options?.method ?? "GET"} ${url}` === request) return answer();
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
    expect(card.getByText("Associação")).toBeTruthy();
    expect(card.getByText("490 m")).toBeTruthy();
    expect(card.getByText("CNPJ verificado")).toBeTruthy();
    expect(card.getByText("Organização sem fins lucrativos")).toBeTruthy();
    const causes = card.getAllByRole("listitem").map((cause) => cause.textContent);
    expect(causes).toEqual(["Animais", "Meio ambiente"]);
    expect(card.getByText("3 necessidades abertas")).toBeTruthy();
    expect(screen.getByText("1 necessidade aberta")).toBeTruthy();
    expect(screen.getByText("Nenhuma necessidade aberta")).toBeTruthy();
    expect(screen.getByText("3,2 km")).toBeTruthy();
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

  it("shows the causes and the name only in the search by cause or name", async () => {
    mockFetch({
      ...DONOR_SESSION,
      [search()]: { body: [RESULT] },
      [search(10, "cause_text")]: { body: [RESULT] },
    });
    const user = renderApp("/buscar");
    await screen.findByRole("heading", { name: "Amigos dos Animais" });
    expect(screen.queryByRole("group", { name: "Causas" })).toBeNull();
    expect(screen.queryByRole("searchbox", { name: "Nome da instituição" })).toBeNull();

    await user.click(strategy("Por causa ou nome"));

    const group = within(screen.getByRole("group", { name: "Causas" }));
    expect(group.getAllByRole("checkbox")).toHaveLength(10);
    expect(nameField().value).toBe("");
  });

  it("searches the causes marked, in the order of the list", async () => {
    const fetchMock = mockFetch({
      ...DONOR_SESSION,
      [search(10, "cause_text")]: { body: [RESULT] },
      [search(10, "cause_text", "&causes=animals")]: { body: [RESULT] },
      [search(10, "cause_text", "&causes=elderly&causes=animals")]: {
        body: [{ ...RESULT, trade_name: "Duas Causas" }],
      },
    });
    const user = renderApp("/buscar?strategy=cause_text");
    await screen.findByRole("heading", { name: "Amigos dos Animais" });

    await user.click(cause("Animais"));
    await user.click(cause("Idosos"));

    expect(await screen.findByRole("heading", { name: "Duas Causas" })).toBeTruthy();
    expect(cause("Animais").checked).toBe(true);
    expect(requestsMade(fetchMock)).toContain(search(10, "cause_text", "&causes=animals"));
  });

  it("clears the causes marked", async () => {
    mockFetch({
      ...DONOR_SESSION,
      [search(10, "cause_text", "&causes=elderly&causes=animals")]: { body: [RESULT] },
      [search(10, "cause_text")]: { body: [{ ...RESULT, trade_name: "Sem Causas" }] },
    });
    const user = renderApp("/buscar?strategy=cause_text&causes=animals&causes=elderly");
    await screen.findByRole("heading", { name: "Amigos dos Animais" });

    await user.click(screen.getByRole("button", { name: "Limpar causas" }));

    expect(await screen.findByRole("heading", { name: "Sem Causas" })).toBeTruthy();
    expect(cause("Animais").checked).toBe(false);
    expect(screen.queryByRole("button", { name: "Limpar causas" })).toBeNull();
  });

  it("searches the name only when it is sent", async () => {
    const fetchMock = mockFetch({
      ...DONOR_SESSION,
      [search(10, "cause_text")]: { body: [RESULT] },
      [search(10, "cause_text", "&q=lar")]: { body: [{ ...RESULT, trade_name: "Lar" }] },
      [search(10, "cause_text", "&q=saude")]: { body: [{ ...RESULT, trade_name: "Saúde" }] },
    });
    const user = renderApp("/buscar?strategy=cause_text");
    await screen.findByRole("heading", { name: "Amigos dos Animais" });

    await user.type(nameField(), "lar");
    expect(screen.getByRole("heading", { name: "Amigos dos Animais" })).toBeTruthy();
    await user.keyboard("{Enter}");
    expect(await screen.findByRole("heading", { name: "Lar" })).toBeTruthy();
    await user.clear(nameField());
    await user.type(nameField(), "  saude  ");
    await user.click(screen.getByRole("button", { name: "Buscar" }));

    expect(await screen.findByRole("heading", { name: "Saúde" })).toBeTruthy();
    const searches = requestsMade(fetchMock).filter((request) => request.includes("/search"));
    expect(searches).toEqual([
      search(10, "cause_text"),
      search(10, "cause_text", "&q=lar"),
      search(10, "cause_text", "&q=saude"),
    ]);
  });

  it("keeps the causes and the name in other strategies without sending them", async () => {
    const chosen = "&causes=animals&q=lar";
    const fetchMock = mockFetch({
      ...DONOR_SESSION,
      [search(10, "cause_text", chosen)]: { body: [RESULT] },
      [search()]: { body: [{ ...RESULT, trade_name: "Sem Filtro" }] },
    });
    const user = renderApp(`/buscar?strategy=cause_text${chosen}`);
    await screen.findByRole("heading", { name: "Amigos dos Animais" });
    expect(cause("Animais").checked).toBe(true);
    expect(nameField().value).toBe("lar");

    await user.click(strategy("Mais próximas"));
    expect(await screen.findByRole("heading", { name: "Sem Filtro" })).toBeTruthy();
    await user.click(strategy("Por causa ou nome"));

    expect(await screen.findByRole("heading", { name: "Amigos dos Animais" })).toBeTruthy();
    expect(cause("Animais").checked).toBe(true);
    expect(nameField().value).toBe("lar");
    expect(requestsMade(fetchMock)).toContain(search());
  });

  it("ignores unknown causes and cuts a long name in the address", async () => {
    const name = "a".repeat(200);
    mockFetch({
      ...DONOR_SESSION,
      [search(10, "cause_text", `&causes=animals&q=${name}`)]: { body: [RESULT] },
    });

    renderApp(`/buscar?strategy=cause_text&causes=unknown&causes=animals&q=${name}a`);

    expect(await screen.findByRole("heading", { name: "Amigos dos Animais" })).toBeTruthy();
    expect(nameField().value).toBe(name);
  });

  it("loads 20 more institutions at a time, without repeating any", async () => {
    const firstPage = numbered(1, 20);
    const fetchMock = mockFetch({
      ...DONOR_SESSION,
      [search()]: { body: firstPage },
      [secondPage(search())]: { body: [firstPage[19], ...numbered(21, 21)] },
    });
    const user = renderApp("/buscar");
    await screen.findByRole("heading", { name: "Instituição 20" });

    await user.click(screen.getByRole("button", { name: "Carregar mais" }));

    expect(await screen.findByRole("heading", { name: "Instituição 21" })).toBeTruthy();
    expect(names()).toHaveLength(21);
    expect(screen.queryByRole("button", { name: "Carregar mais" })).toBeNull();
    expect(requestsMade(fetchMock)).toContain(secondPage(search()));
  });

  it("keeps offering more while the pages come full", async () => {
    mockFetch({
      ...DONOR_SESSION,
      [search()]: { body: numbered(1, 20) },
      [secondPage(search())]: { body: numbered(21, 40) },
    });
    const user = renderApp("/buscar");
    await screen.findByRole("heading", { name: "Instituição 20" });

    await user.click(screen.getByRole("button", { name: "Carregar mais" }));

    expect(await screen.findByRole("heading", { name: "Instituição 40" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Carregar mais" })).toBeTruthy();
  });

  it("drops a next page that arrives after the filters changed and changed back", async () => {
    let answerSecondPage: (response: Response) => void = () => undefined;
    const late = new Promise<Response>((resolve) => {
      answerSecondPage = resolve;
    });
    mockFetch({
      ...DONOR_SESSION,
      [search()]: { body: numbered(1, 20) },
      [search(10, "best_match")]: {
        body: [{ ...RESULT, trade_name: "Outra Busca", score: 15, match_reasons: [] }],
      },
    });
    answerRequest(secondPage(search()), () => late);
    const user = renderApp("/buscar");
    await screen.findByRole("heading", { name: "Instituição 20" });
    await user.click(screen.getByRole("button", { name: "Carregar mais" }));
    expect(screen.getByRole("button", { name: "Carregando…" })).toBeTruthy();

    await user.click(strategy("Melhor match"));
    await screen.findByRole("heading", { name: "Outra Busca" });
    await user.click(strategy("Mais próximas"));
    await screen.findByRole("heading", { name: "Instituição 20" });
    answerSecondPage(Response.json(numbered(21, 40)));
    await settled();

    expect(names()).toHaveLength(20);
    expect(screen.getByRole("button", { name: "Carregar mais" })).toBeTruthy();
  });

  it("does not offer more when the page is not full", async () => {
    mockFetch({ ...DONOR_SESSION, [search()]: { body: numbered(1, 19) } });

    renderApp("/buscar");

    expect(await screen.findByRole("heading", { name: "Instituição 19" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Carregar mais" })).toBeNull();
  });

  it("keeps the list when loading more fails", async () => {
    mockFetch({
      ...DONOR_SESSION,
      [search()]: { body: numbered(1, 20) },
      [secondPage(search())]: { status: 500, body: {} },
    });
    const user = renderApp("/buscar");
    await screen.findByRole("heading", { name: "Instituição 20" });

    await user.click(screen.getByRole("button", { name: "Carregar mais" }));

    expect((await screen.findByRole("alert")).textContent).toBe(
      "O servidor não conseguiu concluir a operação. Tente novamente.",
    );
    expect(names()).toHaveLength(20);
    expect(screen.getByRole("button", { name: "Carregar mais" })).toBeTruthy();
  });

  it("starts from the first page when a filter changes", async () => {
    const fetchMock = mockFetch({
      ...DONOR_SESSION,
      [search()]: { body: numbered(1, 20) },
      [secondPage(search())]: { body: numbered(21, 25) },
      [search(10, "best_match")]: {
        body: [{ ...RESULT, trade_name: "Outra Busca", score: 15, match_reasons: [] }],
      },
    });
    const user = renderApp("/buscar");
    await screen.findByRole("heading", { name: "Instituição 20" });
    await user.click(screen.getByRole("button", { name: "Carregar mais" }));
    await screen.findByRole("heading", { name: "Instituição 25" });

    await user.click(strategy("Melhor match"));

    expect(await screen.findByRole("heading", { name: "Outra Busca" })).toBeTruthy();
    expect(names()).toEqual(["Outra Busca"]);
    expect(requestsMade(fetchMock)).toContain(search(10, "best_match"));
  });

  it("shows that it is loading and then that nothing was found", async () => {
    mockFetch({ ...DONOR_SESSION, [search()]: { body: [] } });

    renderApp("/buscar");

    expect(await screen.findByText("Buscando instituições…")).toBeTruthy();
    expect(await screen.findByText("Nenhuma instituição encontrada em até 10 km.")).toBeTruthy();
    expect(screen.getByText("Tente aumentar a distância.")).toBeTruthy();
  });

  it.each([
    ["max_distance_km=20", 20, "nearest", "Ainda não há instituições cadastradas por perto."],
    [
      "strategy=cause_text",
      10,
      "cause_text",
      "Tente aumentar a distância ou mudar as causas e o nome.",
    ],
    ["strategy=cause_text&max_distance_km=20", 20, "cause_text", "Tente mudar as causas e o nome."],
  ])("suggests what to change when %s finds nothing", async (query, km, chosen, hint) => {
    mockFetch({ ...DONOR_SESSION, [search(km, chosen)]: { body: [] } });

    renderApp(`/buscar?${query}`);

    expect(await screen.findByText(hint)).toBeTruthy();
  });

  it("sends a donor without location to the profile", async () => {
    mockFetch({ ...DONOR_SESSION, [search()]: { status: 422, body: { detail: NO_LOCATION } } });

    renderApp("/buscar");

    expect((await screen.findByRole("alert")).textContent).toBe(NO_LOCATION);
    expect(screen.getByRole("link", { name: "Ir para o meu perfil" }).getAttribute("href")).toBe(
      "/perfil",
    );
  });

  it("does not send to the profile when the API refuses the data", async () => {
    mockFetch({ ...DONOR_SESSION, [search()]: { status: 422, body: { detail: [] } } });

    renderApp("/buscar");

    expect((await screen.findByRole("alert")).textContent).toBe(
      "Alguns dados enviados são inválidos. Revise e tente novamente.",
    );
    expect(screen.queryByRole("link", { name: "Ir para o meu perfil" })).toBeNull();
  });

  it("shows other errors without the profile link", async () => {
    mockFetch({ ...DONOR_SESSION, [search()]: { status: 500, body: {} } });

    renderApp("/buscar");

    expect((await screen.findByRole("alert")).textContent).toBe(
      "O servidor não conseguiu concluir a operação. Tente novamente.",
    );
    expect(screen.queryByRole("link", { name: "Ir para o meu perfil" })).toBeNull();
  });

  it("keeps the institutions found, dimmed, while the next search loads", async () => {
    mockFetch({ ...DONOR_SESSION, [search()]: { body: [RESULT] } });
    answerRequest(search(5), () => new Promise<Response>(() => undefined));
    renderApp("/buscar");
    await screen.findByRole("heading", { name: "Amigos dos Animais" });

    fireEvent.change(slider(), { target: { value: "5" } });

    expect(await screen.findByText("Buscando instituições…")).toBeTruthy();
    expect(names()).toEqual(["Amigos dos Animais"]);
    const list = screen.getByRole("list", { name: "Instituições encontradas" });
    expect(list.parentElement?.getAttribute("aria-busy")).toBe("true");
  });

  it("keeps the newest search when an older answer arrives late", async () => {
    let answerFirst: (response: Response) => void = () => undefined;
    const late = new Promise<Response>((resolve) => {
      answerFirst = resolve;
    });
    mockFetch({ ...DONOR_SESSION, [search(5)]: { body: [{ ...RESULT, trade_name: "Nova" }] } });
    answerRequest(search(), () => late);
    renderApp("/buscar");
    await screen.findByText("Buscando instituições…");

    fireEvent.change(slider(), { target: { value: "5" } });
    expect(await screen.findByRole("heading", { name: "Nova" })).toBeTruthy();
    answerFirst(Response.json([{ ...RESULT, trade_name: "Antiga" }]));
    await settled();

    expect(names()).toEqual(["Nova"]);
  });

  it("shows the network error", async () => {
    mockFetch(DONOR_SESSION);
    answerRequest(search(), () => Promise.reject(new TypeError("Failed to fetch")));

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
