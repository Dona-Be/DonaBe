import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DONOR_SESSION, mockFetch, renderApp, requestsMade } from "./helpers";
import {
  answerRequest,
  found,
  names,
  numbered,
  RESULT,
  search,
  secondPage,
  settled,
  strategy,
} from "./search";

describe("InstitutionSearch pages", () => {
  it("loads 20 more institutions at a time, without repeating any", async () => {
    const firstPage = numbered(1, 20);
    const fetchMock = mockFetch({
      ...DONOR_SESSION,
      [search()]: { body: found(firstPage, true) },
      [secondPage(search())]: { body: found([firstPage[19], ...numbered(21, 21)]) },
    });
    const user = renderApp("/buscar");
    await screen.findByRole("heading", { name: "Instituição 20" });

    await user.click(screen.getByRole("button", { name: "Carregar mais" }));

    expect(await screen.findByRole("heading", { name: "Instituição 21" })).toBeTruthy();
    expect(names()).toHaveLength(21);
    expect(screen.queryByRole("button", { name: "Carregar mais" })).toBeNull();
    expect(requestsMade(fetchMock)).toContain(secondPage(search()));
  });

  it("keeps offering more while the API says there is more", async () => {
    mockFetch({
      ...DONOR_SESSION,
      [search()]: { body: found(numbered(1, 20), true) },
      [secondPage(search())]: { body: found(numbered(21, 40), true) },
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
      [search()]: { body: found(numbered(1, 20), true) },
      [search(10, "best_match")]: {
        body: found([{ ...RESULT, trade_name: "Outra Busca", score: 15, match_reasons: [] }]),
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
    answerSecondPage(Response.json(found(numbered(21, 40), true)));
    await settled();

    expect(names()).toHaveLength(20);
    expect(screen.getByRole("button", { name: "Carregar mais" })).toBeTruthy();
  });

  it("does not offer more after a full page when the API says it ended", async () => {
    mockFetch({ ...DONOR_SESSION, [search()]: { body: found(numbered(1, 20)) } });

    renderApp("/buscar");

    expect(await screen.findByRole("heading", { name: "Instituição 20" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Carregar mais" })).toBeNull();
  });

  it("keeps the list when loading more fails", async () => {
    mockFetch({
      ...DONOR_SESSION,
      [search()]: { body: found(numbered(1, 20), true) },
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
      [search()]: { body: found(numbered(1, 20), true) },
      [secondPage(search())]: { body: found(numbered(21, 25)) },
      [search(10, "best_match")]: {
        body: found([{ ...RESULT, trade_name: "Outra Busca", score: 15, match_reasons: [] }]),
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
});
