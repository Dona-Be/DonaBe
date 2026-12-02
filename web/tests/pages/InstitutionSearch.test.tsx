import { screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { MY_INTENTS, PAGE, publicPage } from "../support/donations";
import { held } from "../support/fakeApi";
import { result } from "../support/fixtures";
import { MARIA } from "../support/people";
import {
  ANIMALS,
  asked,
  CAUSE_TEXT,
  found,
  names,
  NEAREST,
  openSearch,
  slider,
  strategy,
  ticked,
} from "../support/search";

const LONG_NAME = "a".repeat(200);
const VERIFIED = { name: "CNPJ verificado" };
const loaded = () => screen.findByRole("heading", { name: "Amigos dos Animais" });

it("shows the nearest institutions and their best match", async () => {
  const reasons = ["Fica a até 2 km de você", "Atende sua causa: Animais"];
  const best = { ...ANIMALS, score: 45, match_reasons: reasons };
  const lar = result(2, "", {
    trade_name: null,
    legal_name: "LAR DOS IDOSOS",
    causes: [],
    verdict: "likely_charity",
    open_needs_count: 1,
  });
  const blue = result(3, "Casa Azul", {
    verdict: "unlikely",
    distance_km: 3.24,
    open_needs_count: 0,
  });
  const { user, api } = openSearch(
    ({ query }) => found(query.get("strategy") === "best_match" ? [best] : [ANIMALS, lar, blue]),
    "/buscar",
    { [PAGE]: publicPage([]), [MY_INTENTS]: { status: 200, body: [] } },
  );

  await loaded();
  expect(names()).toEqual(["Amigos dos Animais", "LAR DOS IDOSOS", "Casa Azul"]);
  expect(screen.getAllByRole("img", VERIFIED)).toHaveLength(2);
  const [first, second, third] = screen.getAllByRole("article").map((card) => within(card));
  const link = first.getByRole("link", { name: "Amigos dos Animais" });
  expect(link.getAttribute("href")).toBe("/instituicoes/1");
  expect(first.getByText("Associação")).toBeTruthy();
  expect(first.getByText("490 m")).toBeTruthy();
  expect(first.getByRole("img", VERIFIED).getAttribute("title")).toBe("CNPJ verificado");
  expect(second.getByRole("img", VERIFIED)).toBeTruthy();
  const causes = first.getAllByRole("listitem").map(({ textContent }) => textContent);
  expect(causes).toEqual(["Animais", "Meio ambiente"]);
  expect(first.getByText("3 necessidades abertas")).toBeTruthy();
  expect(second.getByText("1 necessidade aberta")).toBeTruthy();
  expect(third.getByText("3,2 km")).toBeTruthy();
  expect(third.getByText("Nenhuma necessidade aberta")).toBeTruthy();
  expect(third.queryByRole("img", VERIFIED)).toBeNull();
  expect(slider().value).toBe("10");
  expect(strategy("Mais próximas").checked).toBe(true);
  await user.click(strategy("Melhor match"));

  expect(await screen.findByText("45 pontos")).toBeTruthy();
  const listed = within(screen.getByRole("list", { name: "Motivos da pontuação" }));
  expect(listed.getAllByRole("listitem").map(({ textContent }) => textContent)).toEqual(reasons);
  expect(asked(api)).toEqual([NEAREST, "strategy=best_match&max_distance_km=10&page=1"]);
  await user.click(screen.getByRole("link", { name: "Amigos dos Animais" }));
  expect(await screen.findByRole("heading", { name: "Aacd Ibirapuera" })).toBeTruthy();
});

it.each([
  {
    label: "radius out of range",
    path: "/buscar?strategy=best_match&max_distance_km=21",
    query: "strategy=best_match&max_distance_km=10&page=1",
    marked: [],
    name: null,
  },
  {
    label: "unknown cause and long name",
    path: `/buscar?strategy=cause_text&max_distance_km=0&causes=unknown&causes=animals&q=${LONG_NAME}a`,
    query: `${CAUSE_TEXT}&causes=animals&q=${LONG_NAME}&page=1`,
    marked: ["Animais"],
    name: LONG_NAME,
  },
])("reads the filters from the address ($label)", async (row) => {
  const { api } = openSearch(found([ANIMALS]), row.path);

  await loaded();
  expect(asked(api)).toEqual([row.query]);
  expect(slider().value).toBe("10");
  expect(ticked()).toEqual(row.marked);
  const field = screen.queryByRole<HTMLInputElement>("searchbox", { name: "Nome da instituição" });
  expect(field?.value ?? null).toBe(row.name);
});

it.each([
  { label: "19 km", query: "max_distance_km=19", km: 19, hint: "Tente aumentar a distância." },
  {
    label: "20 km",
    query: "max_distance_km=20",
    km: 20,
    hint: "Ainda não há instituições cadastradas por perto.",
  },
  {
    label: "causes and name, 19 km",
    query: "strategy=cause_text&max_distance_km=19",
    km: 19,
    hint: "Tente aumentar a distância ou mudar as causas e o nome.",
  },
  {
    label: "causes and name, 20 km",
    query: "strategy=cause_text&max_distance_km=20",
    km: 20,
    hint: "Tente mudar as causas e o nome.",
  },
])("suggests what to change when nothing is found ($label)", async (row) => {
  const later = held();
  openSearch(later, `/buscar?${row.query}`);

  expect(await screen.findByText("Buscando instituições…")).toBeTruthy();
  await later.release(found([]));

  const empty = `Nenhuma instituição encontrada em até ${String(row.km)} km.`;
  expect(await screen.findByText(empty)).toBeTruthy();
  expect(screen.getByText(row.hint)).toBeTruthy();
});

it("explains why the first search failed", async () => {
  const detail = "Informe seu CEP no perfil para buscar instituições perto de você.";
  const withoutCep = { status: 200, body: { ...MARIA, postal_code: null } };
  openSearch({ status: 422, body: { detail } }, "/buscar", { "GET /api/profiles/me": withoutCep });

  expect((await screen.findByRole("alert")).textContent).toBe(detail);
  expect(screen.queryByText("Buscando instituições…")).toBeNull();
  expect(screen.queryByRole("list", { name: "Instituições encontradas" })).toBeNull();
});
