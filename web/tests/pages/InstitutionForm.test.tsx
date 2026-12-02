import { screen } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { expect, it } from "vitest";
import { asManager } from "../support/people";
import { consult, LOOKUP, PREVIEW } from "../support/registration";
import { renderApp } from "../support/render";

const CREATE = "POST /api/institutions";
const LIMITED = [
  "Site (opcional)",
  "Instagram (opcional)",
  "Facebook (opcional)",
  "X (Twitter) (opcional)",
  "Rua",
  "Número",
  "Complemento (opcional)",
  "Bairro",
  "Cidade",
  "E-mail de contato",
];
const field = (label: string) => screen.getByLabelText<HTMLInputElement>(label);
const phone = () => screen.getByLabelText<HTMLInputElement>(/^Telefone/);
const button = (name: string) => screen.getByRole("button", { name });

async function openDetails(user: UserEvent) {
  await consult(user);
  await user.click(await screen.findByRole("button", { name: "Continuar para os detalhes" }));
  await user.type(field("Descrição"), "Reabilitação e inclusão.");
  await user.type(field("DDD"), "11");
  await user.type(phone(), "2000-0000");
}

it("shows each refusal only on its step", async () => {
  const taken = "Já existe uma instituição cadastrada com o CNPJ 60979457000111.";
  const tooMany = "Muitas tentativas. Tente novamente mais tarde.";
  const { user } = renderApp("/instituicoes/nova", asManager(), {
    [LOOKUP]: [
      { status: 200, body: PREVIEW },
      { status: 429, body: { detail: tooMany } },
    ],
    [CREATE]: { status: 409, body: { detail: taken } },
  });

  await openDetails(user);
  await user.type(field("E-mail de contato"), "contato@exemplo.org");
  await user.click(button("Cadastrar instituição"));
  expect((await screen.findByRole("alert")).textContent).toBe(taken);
  await user.click(button("Voltar"));
  expect(screen.queryByRole("alert")).toBeNull();

  await user.click(button("Consultar CNPJ"));
  expect((await screen.findByRole("alert")).textContent).toBe(tooMany);
  expect(field("CNPJ").readOnly).toBe(false);
  await user.click(button("Continuar para os detalhes"));
  expect(screen.queryByRole("alert")).toBeNull();
});

it("refuses in the browser what the server would refuse", async () => {
  const { user, api } = renderApp("/instituicoes/nova", asManager(), {
    [LOOKUP]: { status: 200, body: PREVIEW },
  });

  await openDetails(user);
  await user.type(field("E-mail de contato"), "contato@exemplo");
  await user.click(button("Cadastrar instituição"));

  expect(api.sent(LOOKUP)).toHaveLength(1);
  expect(api.sent(CREATE)).toEqual([]);
  expect(button("Cadastrar instituição")).toBeTruthy();
  for (const label of LIMITED) {
    await user.clear(field(label));
    await user.paste("a".repeat(201));
    expect(field(label).value, label).toBe("a".repeat(200));
  }
});
