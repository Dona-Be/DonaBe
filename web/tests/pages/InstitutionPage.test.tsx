import { screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import {
  BARE,
  CONTACTS,
  contactOfNeed,
  inNeed,
  MY_INTENTS,
  openNeed,
  PAGE,
  publicPage,
  WITH_PHONE,
} from "../support/donations";
import { intent } from "../support/fixtures";
import { asDonor, asManager } from "../support/people";
import { renderApp } from "../support/render";

const REGISTER = "POST /api/needs/1/intents";
const SERVER_FAILURE = "O servidor não conseguiu concluir a operação. Tente novamente.";
const CONTACT = "Falar com a instituição";
const BLANKETS = openNeed(1, "Cobertores", "20");
const DIAPERS = openNeed(2, "Fraldas");
const ADDRESS = "Avenida Prof Ascendino Reis, 724, VL Clementino, São Paulo, SP, 04027-000";
const SHOWN = [
  "Associação em São Paulo, SP",
  "Organização sem fins lucrativos",
  "ASSOCIACAO DE ASSISTENCIA A CRIANCA DEFICIENTE, CNPJ 60979457000111",
  "(11) 2000-0000",
  ADDRESS,
];
const href = (name: string) => screen.getByRole("link", { name }).getAttribute("href");

it("shows a donor the institution and registers an interest", async () => {
  const refusal = "Já existe um interesse ativo seu nesta necessidade.";
  const { user, api } = renderApp("/instituicoes/1", asDonor(), {
    [PAGE]: publicPage([BLANKETS, DIAPERS, openNeed(3, "Leite em pó")]),
    [CONTACTS]: contactOfNeed,
    [MY_INTENTS]: { status: 200, body: [] },
    [REGISTER]: [
      { status: 409, body: { detail: refusal } },
      { status: 201, body: intent(10, "registered") },
    ],
  });

  expect(await screen.findByRole("heading", { level: 1, name: "Aacd Ibirapuera" })).toBeTruthy();
  for (const text of SHOWN) expect(screen.getByText(text)).toBeTruthy();
  const causes = within(screen.getByRole("list", { name: "Causas atendidas" }));
  expect(causes.getAllByRole("listitem").map(({ textContent }) => textContent)).toEqual([
    "Saúde",
    "Pessoas com deficiência",
  ]);
  expect(screen.getAllByText(/^Quantidade/)).toHaveLength(1);
  expect(inNeed("Cobertores").getByText("Quantidade: 20")).toBeTruthy();
  const text =
    "Olá, Aacd Ibirapuera! Sou Maria Silva e vi no DonaBe a necessidade Cobertores. Como posso ajudar?";
  const whatsapp = await screen.findByRole("link", { name: CONTACT });
  expect(whatsapp.getAttribute("href")).toBe(
    `https://wa.me/551120000000?text=${encodeURIComponent(text)}`,
  );
  expect(whatsapp.getAttribute("target")).toBe("_blank");
  const noPhone = { name: CONTACT, description: "A instituição não cadastrou telefone." };
  const lost = { name: CONTACT, description: "Necessidade não encontrada." };
  expect(await inNeed("Fraldas").findByRole("button", noPhone)).toHaveProperty("disabled", true);
  expect(await inNeed("Leite em pó").findByRole("button", lost)).toHaveProperty("disabled", true);
  const asked = api.requests().filter(({ key }) => key === CONTACTS);
  expect(asked.map(({ query }) => query.get("need_id"))).toEqual(["1", "2", "3"]);
  expect(href("contato@exemplo.org")).toBe("mailto:contato@exemplo.org");
  expect(href("exemplo.org")).toBe("https://exemplo.org");
  expect(href("instagram.com/exemplo")).toBe("https://instagram.com/exemplo");
  expect(href("facebook.com/exemplo")).toBe("https://facebook.com/exemplo");
  await user.click(inNeed("Cobertores").getByRole("button", { name: "Quero doar" }));
  expect(inNeed("Cobertores").queryByRole("link", { name: CONTACT })).toBeNull();
  await user.type(screen.getByLabelText("Mensagem (opcional)"), "Posso entregar amanhã.");
  await user.click(screen.getByRole("button", { name: "Confirmar interesse" }));
  expect((await screen.findByRole("alert")).textContent).toBe(refusal);
  await user.click(screen.getByRole("button", { name: "Confirmar interesse" }));

  expect(await screen.findByText("Interesse registrado")).toBeTruthy();
  const body = { message: "Posso entregar amanhã." };
  expect(api.sent(REGISTER)).toEqual([body, body]);
});

it("does not offer a new interest while the last one is active", async () => {
  renderApp("/instituicoes/1", asDonor(), {
    [PAGE]: publicPage([BLANKETS, DIAPERS]),
    [CONTACTS]: WITH_PHONE,
    [MY_INTENTS]: {
      status: 200,
      body: [
        intent(10, "delivered", { need_id: 1 }),
        intent(11, "received", { need_id: 2 }),
        intent(12, "cancelled", { need_id: 2 }),
      ],
    },
  });

  await screen.findByRole("heading", { name: "Cobertores" });
  expect(await inNeed("Cobertores").findByText("Interesse registrado")).toBeTruthy();
  expect(inNeed("Cobertores").queryByRole("button", { name: "Quero doar" })).toBeNull();
  expect(inNeed("Fraldas").getByRole("button", { name: "Quero doar" })).toBeTruthy();
  expect(inNeed("Fraldas").queryByText("Interesse registrado")).toBeNull();
  for (const title of ["Cobertores", "Fraldas"]) {
    expect(await inNeed(title).findByRole("link", { name: CONTACT })).toBeTruthy();
  }
});

it("shows the load error instead of offering an interest", async () => {
  renderApp("/instituicoes/1", asDonor(), {
    [PAGE]: publicPage([BLANKETS]),
    [CONTACTS]: WITH_PHONE,
    [MY_INTENTS]: { status: 500 },
  });

  expect((await screen.findByRole("alert")).textContent).toBe(SERVER_FAILURE);
  expect(screen.queryByRole("button", { name: "Quero doar" })).toBeNull();
});

it("shows a manager the page without donor actions", async () => {
  const { api } = renderApp("/instituicoes/1", asManager(), {
    [PAGE]: publicPage([BLANKETS], BARE),
  });

  const title = { level: 1, name: "ASSOCIACAO DE ASSISTENCIA A CRIANCA DEFICIENTE" };
  expect(await screen.findByRole("heading", title)).toBeTruthy();
  expect(screen.getByText("CNPJ 60979457000111")).toBeTruthy();
  expect(screen.queryByRole("list", { name: "Causas atendidas" })).toBeNull();
  expect(screen.getAllByRole("term").map(({ textContent }) => textContent)).toEqual(["Endereço"]);
  expect(screen.getByText(ADDRESS)).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Quero doar" })).toBeNull();
  expect(screen.queryByText(CONTACT)).toBeNull();
  const asked = api.requests().map(({ key }) => key);
  expect(asked).toContain(PAGE);
  expect(asked).not.toContain(MY_INTENTS);
  expect(asked).not.toContain(CONTACTS);
});

it.each([
  { label: "no such institution", path: "/instituicoes/2", asked: ["GET /api/institutions/2"] },
  { label: "id 0", path: "/instituicoes/0", asked: [] },
])("says the institution does not exist ($label)", async (row) => {
  const missing = { status: 404, body: { detail: "Instituição não encontrada." } };
  const { api } = renderApp(row.path, asDonor(), { "GET /api/institutions/2": missing });

  expect((await screen.findByRole("alert")).textContent).toBe("Instituição não encontrada.");
  const keys = api.requests().map(({ key }) => key);
  expect(keys.filter((key) => key.includes("/api/institutions"))).toEqual(row.asked);
});
