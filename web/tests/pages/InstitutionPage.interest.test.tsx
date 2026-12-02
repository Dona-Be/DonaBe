import { screen } from "@testing-library/react";
import { expect, it } from "vitest";
import {
  CONTACTS,
  inNeed,
  MY_INTENTS,
  openNeed,
  PAGE,
  publicPage,
  WITH_PHONE,
} from "../support/donations";
import { intent } from "../support/fixtures";
import { asDonor } from "../support/people";
import { renderApp } from "../support/render";

const REGISTER = "POST /api/needs/1/intents";
const SERVER_FAILURE = "O servidor não conseguiu concluir a operação. Tente novamente.";
const CONTACT = "Contatar instituição";
const MESSAGE = "Mensagem (opcional)";
const BLANKETS = openNeed(1, "Cobertores", "20");
const DIAPERS = openNeed(2, "Fraldas");

it("registers an interest in the form under the need", async () => {
  const refusal = "Já existe um interesse ativo seu nesta necessidade.";
  const { user, api } = renderApp("/instituicoes/1", asDonor(), {
    [PAGE]: publicPage([BLANKETS, DIAPERS]),
    [CONTACTS]: WITH_PHONE,
    [MY_INTENTS]: { status: 200, body: [] },
    [REGISTER]: [
      { status: 409, body: { detail: refusal } },
      { status: 201, body: intent(10, "registered") },
    ],
  });

  await screen.findByRole("heading", { name: "Cobertores" });
  await user.click(inNeed("Cobertores").getByRole("button", { name: "Quero doar" }));
  expect(inNeed("Cobertores").queryByRole("button", { name: "Quero doar" })).toBeNull();
  expect(await inNeed("Cobertores").findByRole("link", { name: CONTACT })).toBeTruthy();
  await user.click(inNeed("Fraldas").getByRole("button", { name: "Quero doar" }));
  expect(inNeed("Cobertores").getByRole("button", { name: "Quero doar" })).toBeTruthy();
  expect(inNeed("Cobertores").queryByLabelText(MESSAGE)).toBeNull();
  await user.click(inNeed("Fraldas").getByRole("button", { name: "Cancelar" }));
  expect(screen.queryByLabelText(MESSAGE)).toBeNull();
  await user.click(inNeed("Cobertores").getByRole("button", { name: "Quero doar" }));
  await user.type(inNeed("Cobertores").getByLabelText(MESSAGE), "Posso entregar amanhã.");
  await user.click(screen.getByRole("button", { name: "Confirmar interesse" }));
  expect((await screen.findByRole("alert")).textContent).toBe(refusal);
  await user.click(screen.getByRole("button", { name: "Confirmar interesse" }));

  expect(await inNeed("Cobertores").findByText("Interesse registrado")).toBeTruthy();
  expect(screen.queryByLabelText(MESSAGE)).toBeNull();
  expect(inNeed("Cobertores").getByRole("link", { name: CONTACT })).toBeTruthy();
  const body = { message: "Posso entregar amanhã." };
  expect(api.sent(REGISTER)).toEqual([body, body]);
  expect(api.requests().filter(({ key }) => key === CONTACTS)).toHaveLength(2);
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
  expect(await inNeed("Cobertores").findByRole("link", { name: CONTACT })).toBeTruthy();
});
