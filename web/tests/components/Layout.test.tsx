import { screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { held } from "../support/fakeApi";
import { asDonor, MARIA } from "../support/people";
import { renderApp } from "../support/render";

const SERVER_FAILURE = "O servidor não conseguiu concluir a operação. Tente novamente.";
const button = (name: string) => screen.getByRole("button", { name });

it("a failed logout keeps the page and a late save does not log back in", async () => {
  const logout = held();
  const save = held();
  const { user } = renderApp("/perfil", asDonor(), {
    "POST /api/auth/logout": [logout, { status: 204 }],
    "PATCH /api/profiles/me": save,
  });
  await screen.findByRole("heading", { name: "Meu perfil" });

  await user.click(button("Sair"));
  expect(button("Sair").hasAttribute("disabled")).toBe(true);
  await logout.release({ status: 500 });

  expect((await screen.findByRole("alert")).textContent).toBe(SERVER_FAILURE);
  expect(screen.getByRole("heading", { name: "Meu perfil" })).toBeTruthy();
  await user.click(button("Salvar"));
  expect(button("Salvar").hasAttribute("disabled")).toBe(true);
  await user.click(button("Sair"));
  expect(await screen.findByRole("link", { name: "Entrar com o Google" })).toBeTruthy();
  await save.release({ status: 200, body: MARIA });

  expect(screen.getByRole("link", { name: "Entrar com o Google" })).toBeTruthy();
  expect(screen.queryByRole("heading", { name: "Meu perfil" })).toBeNull();
});
