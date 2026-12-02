import { screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { held } from "../support/fakeApi";
import { asManager, INSTITUTION } from "../support/people";
import { consult, LOOKUP, PREVIEW } from "../support/registration";
import { renderApp } from "../support/render";

const MINE = "GET /api/institutions/me";
const CREATE = "POST /api/institutions";
const EDIT = "PATCH /api/institutions/1";
const field = (label: string) => screen.getByLabelText<HTMLInputElement>(label);
const button = (name: string) => screen.getByRole("button", { name });
const link = (name: string) => screen.getByRole("link", { name });

it("registers the first institution from its CNPJ", async () => {
  const lookup = held();
  const { user, api } = renderApp("/instituicoes", asManager(), {
    [MINE]: [
      { status: 200, body: [] },
      { status: 200, body: [INSTITUTION] },
    ],
    [LOOKUP]: lookup,
    [CREATE]: { status: 201, body: INSTITUTION },
  });

  expect(
    await screen.findByRole("heading", { name: "Você ainda não cadastrou uma instituição" }),
  ).toBeTruthy();
  await user.click(link("Cadastrar instituição"));
  await consult(user);
  expect(field("CNPJ").readOnly).toBe(true);
  await lookup.release({ status: 200, body: PREVIEW });

  expect(await screen.findByText(INSTITUTION.legal_name)).toBeTruthy();
  expect(screen.getByText("Associação")).toBeTruthy();
  expect(screen.getByText("Organização sem fins lucrativos")).toBeTruthy();
  expect(
    screen.getByText("NÃO - Atividade principal: 8630501 - Atividade médica ambulatorial"),
  ).toBeTruthy();
  expect(
    screen.getByText("Avenida Prof Ascendino Reis, 724, VL Clementino, São Paulo, SP, 04027-000"),
  ).toBeTruthy();
  await user.click(button("Continuar para os detalhes"));
  await user.clear(field("Nome fantasia"));
  await user.type(field("Nome fantasia"), "Aacd Ibirapuera");
  await user.type(field("Descrição"), "Reabilitação e inclusão.");
  await user.click(screen.getByRole("checkbox", { name: "Animais" }));
  await user.type(field("DDD"), "11");
  await user.type(field("Telefone"), "987654321");
  await user.type(field("E-mail de contato"), "contato@aacd.org.br");
  await user.click(button("Cadastrar instituição"));

  expect(await screen.findByRole("heading", { name: "Aacd Ibirapuera" })).toBeTruthy();
  expect(screen.getByRole("heading", { name: "Minhas instituições" })).toBeTruthy();
  expect(screen.getByText("São Paulo, SP · CNPJ 60.979.457/0001-11")).toBeTruthy();
  const actions = screen.getAllByRole("link", { name: /^(Editar|Necessidades|Ver página)$/ });
  expect(actions.map((item) => [item.textContent, item.getAttribute("href")])).toEqual([
    ["Editar", "/instituicoes/1/editar"],
    ["Necessidades", "/instituicoes/1/necessidades"],
    ["Ver página", "/instituicoes/1"],
  ]);
  expect(api.sent(CREATE)).toEqual([
    {
      cnpj: "60979457000111",
      trade_name: "Aacd Ibirapuera",
      description: "Reabilitação e inclusão.",
      causes: ["animals"],
      phone: "11987654321",
      contact_email: "contato@aacd.org.br",
      website: "",
      instagram: "",
      facebook: "",
      twitter: "",
      street: "Avenida Prof Ascendino Reis",
      number: "724",
      complement: "",
      neighborhood: "VL Clementino",
      city: "São Paulo",
      state: "SP",
      postal_code: "04027-000",
    },
  ]);
});

it("edits the details without the official address", async () => {
  const edited = { ...INSTITUTION, trade_name: "AACD Ibirapuera" };
  const { user, api } = renderApp("/instituicoes/2/editar", asManager(), {
    [MINE]: { status: 200, body: [INSTITUTION] },
    [EDIT]: { status: 200, body: edited },
  });

  expect((await screen.findByRole("alert")).textContent).toBe(
    "Instituição não encontrada entre as suas instituições.",
  );
  expect(api.sent(EDIT)).toEqual([]);
  await user.click(link("Minhas instituições"));
  await user.click(await screen.findByRole("link", { name: "Editar" }));

  expect(await screen.findByRole("heading", { name: "Editar instituição" })).toBeTruthy();
  expect(screen.getByText("60.979.457/0001-11")).toBeTruthy();
  expect(screen.getByText(INSTITUTION.legal_name)).toBeTruthy();
  expect(screen.queryByLabelText("CNPJ")).toBeNull();
  expect(field("CEP").value).toBe("04027-000");
  expect(field("Telefone").value).toBe("2000-0000");
  const official = within(screen.getByRole("region", { name: "Dados oficiais do CNPJ" }));
  expect(official.queryByText(/Avenida Prof Ascendino Reis/)).toBeNull();
  expect(link("Cancelar").getAttribute("href")).toBe("/instituicoes");
  await user.clear(field("Nome fantasia"));
  await user.type(field("Nome fantasia"), "AACD Ibirapuera");
  await user.click(button("Salvar alterações"));

  expect(await screen.findByRole("heading", { name: "Minhas instituições" })).toBeTruthy();
  expect(api.sent(EDIT)).toEqual([
    {
      trade_name: "AACD Ibirapuera",
      description: INSTITUTION.description,
      causes: INSTITUTION.causes,
      phone: INSTITUTION.phone,
      contact_email: INSTITUTION.contact_email,
      website: INSTITUTION.website,
      instagram: INSTITUTION.instagram,
      facebook: INSTITUTION.facebook,
      twitter: INSTITUTION.twitter ?? "",
      street: INSTITUTION.street,
      number: INSTITUTION.number,
      complement: "",
      neighborhood: INSTITUTION.neighborhood,
      city: INSTITUTION.city,
      state: INSTITUTION.state,
      postal_code: "04027-000",
    },
  ]);
});
