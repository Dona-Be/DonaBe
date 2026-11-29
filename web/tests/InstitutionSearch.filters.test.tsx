import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DONOR_SESSION, mockFetch, renderApp, requestsMade } from "./helpers";
import { cause, found, nameField, RESULT, search, strategy } from "./search";

describe("InstitutionSearch filters", () => {
  it("reads the strategy from the address", async () => {
    mockFetch({
      ...DONOR_SESSION,
      [search(10, "best_match")]: { body: found([{ ...RESULT, score: 20, match_reasons: [] }]) },
    });

    renderApp("/buscar?strategy=best_match");

    expect(await screen.findByText("20 pontos")).toBeTruthy();
    expect(strategy("Melhor match").checked).toBe(true);
  });

  it("ignores an unknown strategy in the address", async () => {
    mockFetch({ ...DONOR_SESSION, [search()]: { body: found([RESULT]) } });

    renderApp("/buscar?strategy=unknown");

    expect(await screen.findByRole("heading", { name: "Amigos dos Animais" })).toBeTruthy();
    expect(strategy("Mais próximas").checked).toBe(true);
  });

  it("shows the causes and the name only in the search by cause or name", async () => {
    mockFetch({
      ...DONOR_SESSION,
      [search()]: { body: found([RESULT]) },
      [search(10, "cause_text")]: { body: found([RESULT]) },
    });
    const user = renderApp("/buscar");
    await screen.findByRole("heading", { name: "Amigos dos Animais" });
    expect(screen.queryByRole("group", { name: /^Causas ?\(/ })).toBeNull();
    expect(screen.queryByRole("searchbox", { name: "Nome da instituição" })).toBeNull();

    await user.click(strategy("Por causa ou nome"));

    const group = within(screen.getByRole("group", { name: /^Causas ?\(/ }));
    expect(group.getAllByRole("checkbox")).toHaveLength(10);
    expect(nameField().value).toBe("");
  });

  it("searches the causes marked, in the order of the list", async () => {
    const fetchMock = mockFetch({
      ...DONOR_SESSION,
      [search(10, "cause_text")]: { body: found([RESULT]) },
      [search(10, "cause_text", "&causes=animals")]: { body: found([RESULT]) },
      [search(10, "cause_text", "&causes=elderly&causes=animals")]: {
        body: found([{ ...RESULT, trade_name: "Duas Causas" }]),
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

  it("searches the name only when it is sent", async () => {
    const fetchMock = mockFetch({
      ...DONOR_SESSION,
      [search(10, "cause_text")]: { body: found([RESULT]) },
      [search(10, "cause_text", "&q=lar")]: { body: found([{ ...RESULT, trade_name: "Lar" }]) },
      [search(10, "cause_text", "&q=saude")]: { body: found([{ ...RESULT, trade_name: "Saúde" }]) },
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
      [search(10, "cause_text", chosen)]: { body: found([RESULT]) },
      [search()]: { body: found([{ ...RESULT, trade_name: "Sem Filtro" }]) },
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
      [search(10, "cause_text", `&causes=animals&q=${name}`)]: { body: found([RESULT]) },
    });

    renderApp(`/buscar?strategy=cause_text&causes=unknown&causes=animals&q=${name}a`);

    expect(await screen.findByRole("heading", { name: "Amigos dos Animais" })).toBeTruthy();
    expect(nameField().value).toBe(name);
  });
});
