import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DONOR_SESSION, mockFetch, renderApp } from "./helpers";
import {
  answerRequest,
  found,
  names,
  NO_LOCATION,
  RESULT,
  search,
  settled,
  slider,
} from "./search";

describe("InstitutionSearch states", () => {
  it("shows that it is loading and then that nothing was found", async () => {
    mockFetch({ ...DONOR_SESSION, [search()]: { body: found([]) } });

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
    mockFetch({ ...DONOR_SESSION, [search(km, chosen)]: { body: found([]) } });

    renderApp(`/buscar?${query}`);

    expect(await screen.findByText(hint)).toBeTruthy();
  });

  it("shows why a donor without location cannot search", async () => {
    mockFetch({ ...DONOR_SESSION, [search()]: { status: 422, body: { detail: NO_LOCATION } } });

    renderApp("/buscar");

    expect((await screen.findByRole("alert")).textContent).toBe(NO_LOCATION);
  });

  it("shows other errors", async () => {
    mockFetch({ ...DONOR_SESSION, [search()]: { status: 500, body: {} } });

    renderApp("/buscar");

    expect((await screen.findByRole("alert")).textContent).toBe(
      "O servidor não conseguiu concluir a operação. Tente novamente.",
    );
  });

  it("keeps the institutions found, dimmed, while the next search loads", async () => {
    mockFetch({ ...DONOR_SESSION, [search()]: { body: found([RESULT]) } });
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
    mockFetch({
      ...DONOR_SESSION,
      [search(5)]: { body: found([{ ...RESULT, trade_name: "Nova" }]) },
    });
    answerRequest(search(), () => late);
    renderApp("/buscar");
    await screen.findByText("Buscando instituições…");

    fireEvent.change(slider(), { target: { value: "5" } });
    expect(await screen.findByRole("heading", { name: "Nova" })).toBeTruthy();
    answerFirst(Response.json(found([{ ...RESULT, trade_name: "Antiga" }])));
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
});
