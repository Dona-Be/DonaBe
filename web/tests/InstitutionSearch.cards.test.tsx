import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  DONOR_SESSION,
  INSTITUTION,
  MANAGER_SESSION,
  mockFetch,
  renderApp,
  requestsMade,
} from "./helpers";
import { found, names, RESULT, search, slider, strategy } from "./search";

describe("InstitutionSearch cards", () => {
  it("shows a donor the nearest institutions in cards", async () => {
    const others = [
      { ...RESULT, id: 2, trade_name: null, legal_name: "LAR DOS IDOSOS", causes: [] },
      { ...RESULT, id: 3, trade_name: "Casa Azul", distance_km: 3.24 },
    ];
    const fetchMock = mockFetch({
      ...DONOR_SESSION,
      [search()]: {
        body: found([
          RESULT,
          { ...others[0], open_needs_count: 1 },
          { ...others[1], open_needs_count: 0 },
        ]),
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
    const causes = card.getAllByRole("listitem").map((cause) => cause.textContent);
    expect(causes).toEqual(["Animais", "Meio ambiente"]);
    expect(card.getByText("3 necessidades abertas")).toBeTruthy();
    expect(screen.getByText("1 necessidade aberta")).toBeTruthy();
    expect(screen.getByText("Nenhuma necessidade aberta")).toBeTruthy();
    expect(screen.getByText("3,2 km")).toBeTruthy();
    expect(slider().value).toBe("10");
    expect(screen.getByText("10 km")).toBeTruthy();
    expect(requestsMade(fetchMock)).toContain(search());
  });

  it.each([
    ["likely_charity", true],
    ["nonprofit", true],
    ["inactive", false],
    ["unlikely", false],
  ])("shows the CNPJ badge of a %s verdict: %s", async (verdict, shown) => {
    mockFetch({ ...DONOR_SESSION, [search()]: { body: found([{ ...RESULT, verdict }]) } });

    renderApp("/buscar");

    await screen.findByRole("heading", { name: "Amigos dos Animais" });
    expect(screen.queryByText("CNPJ verificado") !== null).toBe(shown);
  });

  it("opens the page of the institution from its card", async () => {
    mockFetch({
      ...DONOR_SESSION,
      [search()]: { body: found([RESULT]) },
      "GET /api/institutions/1": { body: { ...INSTITUTION, open_needs: [] } },
    });
    const user = renderApp("/buscar");

    await user.click(await screen.findByRole("link", { name: "Amigos dos Animais" }));

    expect(await screen.findByRole("heading", { name: "Aacd Ibirapuera" })).toBeTruthy();
  });

  it("searches the best match and explains the score", async () => {
    const reasons = ["Fica a até 2 km de você", "Atende sua causa: Animais"];
    const fetchMock = mockFetch({
      ...DONOR_SESSION,
      [search()]: { body: found([RESULT]) },
      [search(10, "best_match")]: {
        body: found([{ ...RESULT, score: 45, match_reasons: reasons }]),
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

  it("shows the search link only to donors", async () => {
    mockFetch({ ...DONOR_SESSION, [search()]: { body: found([]) } });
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
