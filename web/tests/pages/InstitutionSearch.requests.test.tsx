import { fireEvent, screen, waitFor } from "@testing-library/react";
import { expect, it } from "vitest";
import { held } from "../support/fakeApi";
import { result } from "../support/fixtures";
import {
  ANIMALS,
  asked,
  cause,
  CAUSE_TEXT,
  found,
  nameField,
  names,
  NEAREST,
  numbered,
  openSearch,
  slider,
  strategy,
  ticked,
} from "../support/search";

const SERVER_FAILURE = "O servidor não conseguiu concluir a operação. Tente novamente.";
const MORE = "Carregar mais";
const loaded = () => screen.findByRole("heading", { name: "Amigos dos Animais" });

it("searches by cause and name", async () => {
  const { user, api } = openSearch(found([ANIMALS]));
  const both = `${CAUSE_TEXT}&causes=elderly&causes=animals`;
  await loaded();

  await user.click(strategy("Por causa ou nome"));
  expect(screen.getAllByRole("checkbox")).toHaveLength(10);
  expect(nameField().value).toBe("");
  await user.click(cause("Animais"));
  await user.click(cause("Idosos"));
  await user.type(nameField(), "lar");
  expect(asked(api)).toHaveLength(4);
  await user.keyboard("{Enter}");
  await user.clear(nameField());
  await user.type(nameField(), "  saude  ");
  await user.click(screen.getByRole("button", { name: "Buscar" }));
  await user.click(strategy("Mais próximas"));
  await user.click(strategy("Por causa ou nome"));

  expect(ticked()).toEqual(["Idosos", "Animais"]);
  expect(nameField().value).toBe("saude");
  expect(asked(api)).toEqual([
    NEAREST,
    `${CAUSE_TEXT}&page=1`,
    `${CAUSE_TEXT}&causes=animals&page=1`,
    `${both}&page=1`,
    `${both}&q=lar&page=1`,
    `${both}&q=saude&page=1`,
    NEAREST,
    `${both}&q=saude&page=1`,
  ]);
});

it("searches the radius the slider rests on", async () => {
  const slow = held();
  const { user, api } = openSearch([found([ANIMALS]), slow, found([ANIMALS])]);
  await loaded();

  fireEvent.change(slider(), { target: { value: "7" } });
  fireEvent.change(slider(), { target: { value: "5" } });

  expect(await screen.findByText("Buscando instituições…", {}, { timeout: 3000 })).toBeTruthy();
  expect([slider().min, slider().max]).toEqual(["1", "20"]);
  expect(screen.getByText("5 km")).toBeTruthy();
  // the search goes out in an effect run after the loading text renders
  await waitFor(() => {
    expect(asked(api)).toEqual([NEAREST, "strategy=nearest&max_distance_km=5&page=1"]);
  });
  const list = screen.getByRole("list", { name: "Instituições encontradas" });
  expect(list.parentElement?.getAttribute("aria-busy")).toBe("true");
  await slow.release(found([result(2, "Mais Perto")]));
  expect(names()).toEqual(["Mais Perto"]);
  await user.click(strategy("Por causa ou nome"));
  expect(slider().value).toBe("5");
  await user.click(screen.getByRole("link", { name: "Buscar instituições" }));
  expect(slider().value).toBe("10");
  expect(asked(api).slice(2)).toEqual(["strategy=cause_text&max_distance_km=5&page=1", NEAREST]);
});

it("keeps the newest search when an older answer arrives late", async () => {
  const older = held();
  openSearch([older, found([result(2, "Nova")])]);
  expect(await screen.findByText("Buscando instituições…")).toBeTruthy();

  fireEvent.change(slider(), { target: { value: "5" } });
  expect(await screen.findByRole("heading", { name: "Nova" }, { timeout: 3000 })).toBeTruthy();
  await older.release(found([result(3, "Antiga")]));

  expect(names()).toEqual(["Nova"]);
});

it("loads more until the API says it ended", async () => {
  const first = numbered(1, 20);
  const second = [first[19], ...numbered(21, 39)];
  const page2 = "strategy=nearest&max_distance_km=10&page=2";
  const { user, api } = openSearch([found(first, true), { status: 500 }, found(second)]);
  await screen.findByRole("heading", { name: "Instituição 20" });

  await user.click(screen.getByRole("button", { name: MORE }));
  expect((await screen.findByRole("alert")).textContent).toBe(SERVER_FAILURE);
  expect(names()).toHaveLength(20);
  await user.click(screen.getByRole("button", { name: MORE }));

  expect(await screen.findByRole("heading", { name: "Instituição 39" })).toBeTruthy();
  expect(names()).toHaveLength(39);
  expect(screen.queryByRole("button", { name: MORE })).toBeNull();
  expect(asked(api)).toEqual([NEAREST, page2, page2]);
});

it("drops a next page asked by older filters", async () => {
  const full = found(numbered(1, 20), true);
  const late = held();
  const { user } = openSearch([full, late, found([result(50, "Outra Busca")]), full]);
  await screen.findByRole("heading", { name: "Instituição 20" });

  await user.click(screen.getByRole("button", { name: MORE }));
  expect(screen.getByRole("button", { name: "Carregando…" })).toBeTruthy();
  await user.click(strategy("Melhor match"));
  expect(await screen.findByRole("heading", { name: "Outra Busca" })).toBeTruthy();
  expect(names()).toEqual(["Outra Busca"]);
  await user.click(strategy("Mais próximas"));
  await screen.findByRole("heading", { name: "Instituição 20" });
  expect(names()).toHaveLength(20);
  await late.release(found(numbered(21, 40), true));

  expect(names()).toHaveLength(20);
  expect(screen.getByRole("button", { name: MORE })).toBeTruthy();
});
