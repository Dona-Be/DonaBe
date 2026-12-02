import { screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { held } from "../support/fakeApi";
import { asVisitor, MARIA } from "../support/people";
import { renderApp } from "../support/render";

const LOGIN = "POST /api/auth/login";
const field = (label: string) => screen.getByLabelText<HTMLInputElement>(label);
const button = (name: string) => screen.getByRole("button", { name });

it("a donor enters with e-mail and password", async () => {
  const answer = held();
  const { user, api } = renderApp("/login", asVisitor(), {
    [LOGIN]: answer,
    "GET /api/intents/me": { status: 200, body: [] },
    "GET /api/notifications/unread-count": { status: 200, body: { count: 0 } },
  });

  await user.type(await screen.findByLabelText("E-mail"), MARIA.email);
  await user.type(field("Senha"), "senha-de-teste");
  await user.click(button("Entrar"));
  expect(button("Entrar").hasAttribute("disabled")).toBe(true);
  await answer.release({ status: 200, body: MARIA });

  expect(await screen.findByRole("heading", { name: "Olá, Maria Silva" })).toBeTruthy();
  expect(api.sent(LOGIN)).toEqual([{ email: MARIA.email, password: "senha-de-teste" }]);
});

it("shows a refused login and lets the password be seen", async () => {
  const refusal = "E-mail ou senha incorretos.";
  const { user } = renderApp("/login", asVisitor(), {
    [LOGIN]: { status: 401, body: { detail: refusal } },
  });

  await user.type(await screen.findByLabelText("E-mail"), MARIA.email);
  await user.type(field("Senha"), "senha-errada");
  expect(field("Senha").type).toBe("password");
  await user.click(button("Mostrar senha"));
  expect(field("Senha").type).toBe("text");
  expect(field("Senha").value).toBe("senha-errada");
  await user.click(button("Ocultar senha"));
  expect(field("Senha").type).toBe("password");
  await user.click(button("Entrar"));

  expect((await screen.findByRole("alert")).textContent).toBe(refusal);
  expect(screen.getByRole("heading", { name: "Entrar" })).toBeTruthy();
  expect(button("Entrar").hasAttribute("disabled")).toBe(false);
});

it("asks for both fields before sending", async () => {
  const { user, api } = renderApp("/login", asVisitor());

  await user.click(await screen.findByRole("button", { name: "Entrar" }));
  await user.type(field("E-mail"), MARIA.email);
  await user.click(button("Entrar"));

  expect(api.sent(LOGIN)).toEqual([]);
});

it.each(["/login", "/cadastro"])(
  "refuses an e-mail without a dot in the domain (%s)",
  async (path) => {
    const { user } = renderApp(path, asVisitor());

    await user.type(await screen.findByLabelText("E-mail"), "maria@exemplo");
    expect(field("E-mail").validity.patternMismatch).toBe(true);
    expect(field("E-mail").maxLength).toBe(200);
    await user.type(field("E-mail"), ".org");

    expect(field("E-mail").validity.valid).toBe(true);
  },
);

it("moves between the login and the signup", async () => {
  const { user } = renderApp("/login", asVisitor());

  await user.click(await screen.findByRole("link", { name: "Criar conta" }));
  expect(await screen.findByRole("heading", { name: "Conta" })).toBeTruthy();
  await user.click(screen.getByRole("link", { name: "Entrar" }));

  expect(await screen.findByRole("heading", { name: "Entrar" })).toBeTruthy();
});
