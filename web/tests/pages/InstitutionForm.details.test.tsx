import { screen } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { expect, it } from "vitest";
import { asManager, INSTITUTION } from "../support/people";
import { consult, LOOKUP, PREVIEW } from "../support/registration";
import { renderApp } from "../support/render";

const MINE = "GET /api/institutions/me";
const CREATE = "POST /api/institutions";
const EDIT = "PATCH /api/institutions/1";
const X = "X (Twitter) (opcional)";
const EMAIL = "E-mail de contato";
const field = (label: string) => screen.getByLabelText<HTMLInputElement>(label);
const button = (name: string) => screen.getByRole("button", { name });
const terms = () => screen.getAllByRole("term").map(({ textContent }) => textContent);

async function fillContacts(user: UserEvent) {
  await user.type(field("DDD"), "11");
  await user.type(screen.getByLabelText(/^Telefone/), "2000-0000");
  await user.type(field(EMAIL), "contato@exemplo.org");
}

it("consults an alphanumeric CNPJ and shows its classification", async () => {
  const preview = { ...PREVIEW, cnpj: "12ABC34501DE35", verdict: "likely_charity" };
  const { user, api } = renderApp("/instituicoes/nova", asManager(), {
    [LOOKUP]: { status: 200, body: preview },
  });

  const cnpj = await screen.findByLabelText<HTMLInputElement>("CNPJ");
  expect(cnpj.getAttribute("inputmode")).toBeNull();
  expect(cnpj.getAttribute("autocapitalize")).toBe("characters");
  expect(cnpj.getAttribute("aria-describedby")).toBeNull();
  await user.type(cnpj, "12abc 34501de35");
  await user.tab();
  expect(cnpj.value).toBe("12.ABC.345/01DE-35");
  await user.click(button("Consultar CNPJ"));

  expect(await screen.findByText("Instituição beneficente")).toBeTruthy();
  expect(terms()).toEqual(["Razão social", "CNPJ", "Tipo", "Classificação", "Endereço"]);
  expect(screen.getByText("12.ABC.345/01DE-35")).toBeTruthy();
  expect(screen.queryByText(/Veredito|Provável|números/)).toBeNull();
  const lookups = api.requests().filter(({ key }) => key === LOOKUP);
  expect(lookups.map(({ query }) => query.get("cnpj"))).toEqual(["12.ABC.345/01DE-35"]);
});

it("requires the contacts and sends the X link", async () => {
  const created = { ...INSTITUTION, twitter: "https://x.com/aacd" };
  const { user, api } = renderApp("/instituicoes/nova", asManager(), {
    [LOOKUP]: { status: 200, body: PREVIEW },
    [CREATE]: { status: 201, body: created },
    [MINE]: { status: 200, body: [created] },
  });

  await consult(user);
  await user.click(await screen.findByRole("button", { name: "Continuar para os detalhes" }));
  const description = field("Descrição");
  expect(description.placeholder).toBe("Conte um pouco sobre o trabalho realizado.");
  expect(description.getAttribute("aria-describedby")).toBeNull();
  expect(screen.getByText("Pode ser WhatsApp.")).toBeTruthy();
  expect(screen.queryByText(/Só os números/)).toBeNull();
  expect(field(EMAIL).required).toBe(true);
  expect(field(X).required).toBe(false);
  expect(field(X).type).toBe("url");
  expect(field(X).placeholder).toBe("https://x.com/");
  await user.type(description, "Reabilitação e inclusão.");
  await user.click(button("Cadastrar instituição"));
  expect(api.sent(CREATE)).toEqual([]);

  await fillContacts(user);
  await user.type(field(X), "x.com/aacd");
  await user.click(button("Cadastrar instituição"));
  expect(api.sent(CREATE)).toEqual([]);
  await user.clear(field(X));
  await user.type(field(X), "https://x.com/aacd");
  await user.click(button("Cadastrar instituição"));

  expect(await screen.findByRole("heading", { name: "Minhas instituições" })).toBeTruthy();
  const contacts = {
    phone: "1120000000",
    contact_email: "contato@exemplo.org",
    twitter: "https://x.com/aacd",
  };
  expect(api.sent(CREATE)).toEqual([expect.objectContaining(contacts)]);
});

it("asks an older institution for the contacts it lacks", async () => {
  const older = {
    ...INSTITUTION,
    phone: null,
    contact_email: null,
    twitter: "https://x.com/exemplo",
  };
  const { user, api } = renderApp("/instituicoes/1/editar", asManager(), {
    [MINE]: { status: 200, body: [older] },
    [EDIT]: { status: 200, body: older },
  });

  expect(await screen.findByRole("heading", { name: "Editar instituição" })).toBeTruthy();
  expect(field(X).value).toBe("https://x.com/exemplo");
  expect(field(EMAIL).value).toBe("");
  await user.click(button("Salvar alterações"));
  expect(api.sent(EDIT)).toEqual([]);

  await fillContacts(user);
  await user.clear(field(X));
  await user.click(button("Salvar alterações"));

  expect(await screen.findByRole("heading", { name: "Minhas instituições" })).toBeTruthy();
  const contacts = { phone: "1120000000", contact_email: "contato@exemplo.org", twitter: "" };
  expect(api.sent(EDIT)).toEqual([expect.objectContaining(contacts)]);
});
