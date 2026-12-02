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
} from "../support/donations";
import { asDonor, asManager, INSTITUTION } from "../support/people";
import { renderApp } from "../support/render";

const CONTACT = "Contatar instituição";
const BLANKETS = openNeed(1, "Cobertores", "20");
const ADDRESS = "Avenida Prof Ascendino Reis, 724, VL Clementino, São Paulo, SP, 04027-000";
const X_LINK = { twitter: "https://x.com/exemplo" };
const SHOWN = [
  "Associação em São Paulo, SP",
  "Organização sem fins lucrativos",
  INSTITUTION.legal_name,
  "(11) 2000-0000",
  "60.979.457/0001-11",
  ADDRESS,
];
const href = (name: string) => screen.getByRole("link", { name }).getAttribute("href");
const terms = () => screen.getAllByRole("term").map(({ textContent }) => textContent);

it("shows a donor the institution with the CNPJ among the contacts", async () => {
  const needs = [BLANKETS, openNeed(2, "Fraldas"), openNeed(3, "Leite em pó")];
  const { api } = renderApp("/instituicoes/1", asDonor(), {
    [PAGE]: publicPage(needs, X_LINK),
    [CONTACTS]: contactOfNeed,
    [MY_INTENTS]: { status: 200, body: [] },
  });

  expect(await screen.findByRole("heading", { level: 1, name: "Aacd Ibirapuera" })).toBeTruthy();
  for (const text of SHOWN) expect(screen.getByText(text)).toBeTruthy();
  expect(screen.queryByText(/CNPJ \d/)).toBeNull();
  expect(terms()).toEqual([
    "Telefone / WhatsApp",
    "E-mail",
    "Site",
    "Instagram",
    "Facebook",
    "X (Twitter)",
    "CNPJ",
    "Endereço",
  ]);
  const causes = within(screen.getByRole("list", { name: "Causas atendidas" }));
  expect(causes.getAllByRole("listitem").map(({ textContent }) => textContent)).toEqual([
    "Saúde",
    "Pessoas com deficiência",
  ]);
  expect(screen.getAllByText(/^Quantidade/)).toHaveLength(1);
  expect(inNeed("Cobertores").getByText("Quantidade: 20")).toBeTruthy();
  const text =
    "Olá, Aacd Ibirapuera! Sou Maria Silva e vi no DonaBe a necessidade Cobertores. Como posso ajudar?";
  const whatsapp = await inNeed("Cobertores").findByRole("link", { name: CONTACT });
  expect(whatsapp.getAttribute("href")).toBe(
    `https://wa.me/551120000000?text=${encodeURIComponent(text)}`,
  );
  expect(whatsapp.getAttribute("target")).toBe("_blank");
  const noPhone = { name: CONTACT, description: "A instituição não cadastrou telefone." };
  const lost = { name: CONTACT, description: "Necessidade não encontrada." };
  expect(await inNeed("Fraldas").findByRole("button", noPhone)).toHaveProperty("disabled", true);
  expect(await inNeed("Leite em pó").findByRole("button", lost)).toHaveProperty("disabled", true);
  const stacked = inNeed("Fraldas")
    .getAllByRole("button")
    .map(({ textContent }) => textContent);
  expect(stacked).toEqual(["Quero doar", CONTACT]);
  const asked = api.requests().filter(({ key }) => key === CONTACTS);
  expect(asked.map(({ query }) => query.get("need_id"))).toEqual(["1", "2", "3"]);
  expect(href("contato@exemplo.org")).toBe("mailto:contato@exemplo.org");
  expect(href("exemplo.org")).toBe("https://exemplo.org");
  expect(href("instagram.com/exemplo")).toBe("https://instagram.com/exemplo");
  expect(href("facebook.com/exemplo")).toBe("https://facebook.com/exemplo");
  expect(href("x.com/exemplo")).toBe("https://x.com/exemplo");
});

it("shows a manager the page without donor actions", async () => {
  const { api } = renderApp("/instituicoes/1", asManager(), {
    [PAGE]: publicPage([BLANKETS], BARE),
  });

  const title = { level: 1, name: INSTITUTION.legal_name };
  expect(await screen.findByRole("heading", title)).toBeTruthy();
  expect(screen.getAllByText(INSTITUTION.legal_name)).toHaveLength(1);
  expect(screen.getByText("60.979.457/0001-11")).toBeTruthy();
  expect(screen.queryByRole("list", { name: "Causas atendidas" })).toBeNull();
  expect(terms()).toEqual(["CNPJ", "Endereço"]);
  expect(screen.getByText(ADDRESS)).toBeTruthy();
  expect(inNeed("Cobertores").getByText("Quantidade: 20")).toBeTruthy();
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
