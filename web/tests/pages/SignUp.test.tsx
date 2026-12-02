import { screen } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { expect, it } from "vitest";
import { asVisitor, JOANA } from "../support/people";
import { renderApp } from "../support/render";

const REGISTER = "POST /api/auth/register";
const PASSWORD = "senha-de-teste";
const field = (label: string) => screen.getByLabelText<HTMLInputElement>(label);
const button = (name: string) => screen.getByRole("button", { name });

async function fill(user: UserEvent, confirmation = PASSWORD) {
  await user.type(await screen.findByLabelText("Nome completo"), JOANA.name);
  await user.type(field("E-mail"), JOANA.email);
  await user.type(field("Crie uma senha"), PASSWORD);
  await user.type(field("Confirme sua senha"), confirmation);
}

it("a visitor creates an account and reaches the role step", async () => {
  const { user, api } = renderApp("/cadastro", asVisitor(), {
    [REGISTER]: { status: 201, body: JOANA },
  });

  expect(await screen.findByRole("heading", { name: "Conta" })).toBeTruthy();
  expect(screen.getByText("Passo 1 de 3")).toBeTruthy();
  expect(document.querySelector('img[src="/logo.svg"]')).toBeNull();
  const google = screen.getByRole("link", { name: "Criar conta com o Google" });
  expect(google.getAttribute("href")).toBe("/api/auth/login/google");
  expect(screen.getByText("Ou com e-mail")).toBeTruthy();
  expect(field("Crie uma senha").minLength).toBe(8);
  expect(field("Crie uma senha").getAttribute("aria-describedby")).toBe(
    screen.getByText("Pelo menos 8 caracteres.").id,
  );
  await fill(user);
  await user.click(button("Continuar"));

  expect(await screen.findByRole("heading", { name: "Seus interesses" })).toBeTruthy();
  expect(screen.getByText("Passo 2 de 3")).toBeTruthy();
  expect(api.sent(REGISTER)).toEqual([
    { name: JOANA.name, email: JOANA.email, password: PASSWORD },
  ]);
});

it("checks the confirmation before sending and explains a taken e-mail", async () => {
  const taken = `Já existe um usuário cadastrado com o e-mail ${JOANA.email}.`;
  const { user, api } = renderApp("/cadastro", asVisitor(), {
    [REGISTER]: { status: 409, body: { detail: taken } },
  });

  await fill(user, "outra-senha");
  const [, showConfirmation] = screen.getAllByRole("button", { name: "Mostrar senha" });
  await user.click(showConfirmation);
  expect(field("Confirme sua senha").type).toBe("text");
  expect(field("Crie uma senha").type).toBe("password");
  await user.click(button("Continuar"));
  expect(screen.getByRole("alert").textContent).toBe("As senhas não são iguais.");
  expect(api.sent(REGISTER)).toEqual([]);
  await user.clear(field("Confirme sua senha"));
  await user.type(field("Confirme sua senha"), PASSWORD);
  await user.click(button("Continuar"));

  expect((await screen.findByRole("alert")).textContent).toBe(taken);
  expect(button("Continuar").hasAttribute("disabled")).toBe(false);
  expect(api.sent(REGISTER)).toHaveLength(1);
});

it("does not send a blank name", async () => {
  const { user, api } = renderApp("/cadastro", asVisitor());

  await user.type(await screen.findByLabelText("Nome completo"), "   ");
  await user.type(field("E-mail"), JOANA.email);
  await user.type(field("Crie uma senha"), PASSWORD);
  await user.type(field("Confirme sua senha"), PASSWORD);
  await user.click(button("Continuar"));

  expect(screen.getByRole("heading", { name: "Conta" })).toBeTruthy();
  expect(api.sent(REGISTER)).toEqual([]);
});
