import { screen } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { expect, it } from "vitest";
import { ANA, asDonor, asManager, MARIA } from "../support/people";
import { renderApp } from "../support/render";

const SAVE = "PATCH /api/profiles/me";
const field = (label: string) => screen.getByLabelText<HTMLInputElement>(label);
const saveButton = () => screen.getByRole("button", { name: "Salvar" });

async function retype(user: UserEvent, label: string, text: string) {
  await user.clear(field(label));
  await user.type(field(label), text);
}

it("a donor edits the profile", async () => {
  const { user, api } = renderApp("/perfil", asDonor(), {
    [SAVE]: { status: 200, body: { ...MARIA, name: "Maria Souza" } },
  });

  await screen.findByRole("heading", { name: "Meu perfil" });
  expect(screen.getByText("Doador")).toBeTruthy();
  expect(screen.getByText("maria@exemplo.com")).toBeTruthy();
  expect(screen.queryByDisplayValue("maria@exemplo.com")).toBeNull();
  expect(document.querySelector("img")?.getAttribute("src")).toBe(MARIA.picture_url);
  expect(field("Nome completo").value).toBe("Maria Silva");
  expect(field("DDD").value).toBe("11");
  expect(field("Telefone").value).toBe("99999-0000");
  expect(field("Telefone").getAttribute("aria-describedby")).toBeNull();
  expect(field("CEP").value).toBe("01310-200");
  expect(field("CEP").getAttribute("aria-describedby")).toBeNull();
  expect(field("Animais").checked).toBe(true);
  await retype(user, "Nome completo", "   ");
  await user.click(saveButton());
  expect(api.sent(SAVE)).toEqual([]);
  await user.clear(field("Nome completo"));
  await user.paste("a".repeat(101));
  expect(field("Nome completo").value).toBe("a".repeat(100));
  await retype(user, "Nome completo", "Maria Souza");
  await retype(user, "DDD", "21");
  await retype(user, "Telefone", "20000000");
  await user.click(field("Saúde"));
  await user.click(field("Idosos"));
  await retype(user, "CEP", "69945000{Enter}");

  expect((await screen.findByRole("status")).textContent).toBe("Perfil atualizado.");
  expect(screen.getByText("Maria Souza")).toBeTruthy();
  expect(api.sent(SAVE)).toEqual([
    {
      name: "Maria Souza",
      phone: "2120000000",
      postal_code: "69945-000",
      preferred_causes: ["animals", "elderly"],
    },
  ]);
});

it("the confirmation gives way to a change, a refusal and an expired session", async () => {
  const refusal = "Muitas tentativas. Tente novamente mais tarde.";
  const saved = { status: 200, body: MARIA };
  const { user } = renderApp("/perfil", asDonor(), {
    [SAVE]: [saved, saved, { status: 429, body: { detail: refusal } }, { status: 401 }],
  });
  await screen.findByRole("heading", { name: "Meu perfil" });

  await user.click(saveButton());
  expect((await screen.findByRole("status")).textContent).toBe("Perfil atualizado.");
  await user.click(field("Idosos"));
  expect(screen.queryByRole("status")).toBeNull();
  await user.click(saveButton());
  expect((await screen.findByRole("status")).textContent).toBe("Perfil atualizado.");
  await user.click(saveButton());

  expect((await screen.findByRole("alert")).textContent).toBe(refusal);
  expect(screen.queryByRole("status")).toBeNull();
  expect(field("Nome completo").value).toBe("Maria Silva");
  expect(field("Idosos").checked).toBe(true);
  await user.click(saveButton());
  expect(await screen.findByRole("link", { name: "Entrar com o Google" })).toBeTruthy();
});

it("a manager edits the name and the phone but cannot remove it", async () => {
  const { user, api } = renderApp("/perfil", asManager(), {
    [SAVE]: { status: 200, body: { ...ANA, name: "Ana Lima", phone: "21987654321" } },
    "GET /api/institutions/me": { status: 200, body: [] },
  });

  await screen.findByRole("heading", { name: "Meu perfil" });
  expect(screen.getByText("Gestor de instituição")).toBeTruthy();
  expect(document.querySelector("img")).toBeNull();
  expect(screen.queryByLabelText("CEP")).toBeNull();
  expect(screen.queryByRole("checkbox")).toBeNull();
  await retype(user, "Nome completo", "Ana Lima");
  await user.clear(field("DDD"));
  await user.clear(field("Telefone"));
  await user.click(saveButton());
  expect(api.sent(SAVE)).toEqual([]);
  await user.type(field("DDD"), "21");
  await user.type(field("Telefone"), "987654321");
  await user.click(saveButton());

  expect((await screen.findByRole("status")).textContent).toBe("Perfil atualizado.");
  expect(api.sent(SAVE)).toEqual([{ name: "Ana Lima", phone: "21987654321" }]);
  await user.click(screen.getByRole("link", { name: "Cancelar" }));
  expect(await screen.findByRole("heading", { name: "Olá, Ana Lima" })).toBeTruthy();
});
