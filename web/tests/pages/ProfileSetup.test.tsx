import { screen } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { expect, it } from "vitest";
import { held, type FakeApi } from "../support/fakeApi";
import { ANA, asNewcomer } from "../support/people";
import { renderApp } from "../support/render";

const MANAGER_SIGNUP = "POST /api/profiles/manager";
const LOGOUT = "POST /api/auth/logout";
const SERVER_FAILURE = "O servidor não conseguiu concluir a operação. Tente novamente.";
const field = (label: string) => screen.getByLabelText<HTMLInputElement>(label);
const asked = (api: FakeApi) => api.requests().map(({ key }) => key);

function control(name: string, role: "button" | "radio" = "button") {
  return screen.getByRole<HTMLInputElement>(role, { name });
}

async function chooseManager(user: UserEvent) {
  await user.click(await screen.findByRole("radio", { name: "Represento uma instituição" }));
  await user.click(control("Continuar"));
}

async function typePhone(user: UserEvent) {
  await user.type(field("DDD"), "11");
  await user.type(field("Telefone"), "987654321");
}

it("a manager leaves a phone and opens the institution registration", async () => {
  const { user, api } = renderApp("/", asNewcomer(), {
    [MANAGER_SIGNUP]: { status: 201, body: ANA },
    // the dashboard shows for a moment before the registration page
    "GET /api/institutions/me": { status: 200, body: [] },
    "GET /api/notifications/unread-count": { status: 200, body: { count: 0 } },
  });

  await chooseManager(user);
  expect(screen.getByRole("heading", { name: "Contato" })).toBeTruthy();
  expect(screen.getByText("Passo 3 de 3")).toBeTruthy();
  expect(field("Telefone").getAttribute("aria-describedby")).toBeNull();
  await user.click(control("Concluir cadastro"));
  expect(api.sent(MANAGER_SIGNUP)).toEqual([]);
  await typePhone(user);
  await user.click(control("Concluir cadastro"));

  expect(await screen.findByRole("heading", { name: "Consulte o CNPJ" })).toBeTruthy();
  expect(api.sent(MANAGER_SIGNUP)).toEqual([{ phone: "11987654321" }]);
});

it("explains a refused signup, keeps the choice and sees the signup expire", async () => {
  const { user } = renderApp("/", asNewcomer(), {
    [MANAGER_SIGNUP]: [
      { status: 409, body: { detail: "Você já escolheu o seu papel." } },
      { status: 401 },
    ],
  });

  await chooseManager(user);
  await typePhone(user);
  await user.click(control("Concluir cadastro"));

  expect((await screen.findByRole("alert")).textContent).toBe("Você já escolheu o seu papel.");
  expect(control("Concluir cadastro").hasAttribute("disabled")).toBe(false);
  await user.click(control("Voltar"));
  expect(screen.getByRole("heading", { name: "Seus interesses" })).toBeTruthy();
  expect(control("Represento uma instituição", "radio").checked).toBe(true);
  await user.click(control("Quero doar", "radio"));
  await user.click(control("Continuar"));
  expect(screen.getByRole("heading", { name: "Local e Contato" })).toBeTruthy();
  await user.click(control("Voltar"));
  await chooseManager(user);
  expect(screen.queryByRole("alert")).toBeNull();
  await typePhone(user);
  await user.click(control("Concluir cadastro"));

  expect(await screen.findByRole("link", { name: "Entrar com o Google" })).toBeTruthy();
});

it("going back from the role step ends the signup and opens its first step", async () => {
  const { user, api } = renderApp("/", asNewcomer(), {
    [LOGOUT]: [{ status: 500 }, { status: 204 }],
  });

  await user.click(await screen.findByRole("button", { name: "Voltar" }));
  expect((await screen.findByRole("alert")).textContent).toBe(SERVER_FAILURE);
  expect(screen.getByRole("heading", { name: "Seus interesses" })).toBeTruthy();
  await user.click(control("Continuar"));
  expect(screen.queryByRole("alert")).toBeNull();
  await user.click(control("Voltar"));
  await user.click(control("Voltar"));

  expect(await screen.findByRole("heading", { name: "Conta" })).toBeTruthy();
  expect(screen.getByText("Passo 1 de 3")).toBeTruthy();
  expect(asked(api)).toEqual(["GET /api/profiles/me", LOGOUT, LOGOUT]);
});

it("the login link ends the signup and holds the step while it leaves", async () => {
  const logout = held();
  const { user, api } = renderApp("/", asNewcomer(), { [LOGOUT]: logout });

  await chooseManager(user);
  await user.click(control("Faça login"));
  expect(control("Voltar").hasAttribute("disabled")).toBe(true);
  expect(control("Concluir cadastro").hasAttribute("disabled")).toBe(true);
  expect(control("Faça login").hasAttribute("disabled")).toBe(true);
  await logout.release({ status: 204 });

  expect(await screen.findByRole("heading", { name: "Entrar" })).toBeTruthy();
  expect(asked(api)).toEqual(["GET /api/profiles/me", LOGOUT]);
});
