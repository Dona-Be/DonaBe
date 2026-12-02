import { screen } from "@testing-library/react";
import { expect, it } from "vitest";
import type { Profile } from "../../src/types/user";
import type { FakeApi } from "../support/fakeApi";
import { asNewcomer, JOANA } from "../support/people";
import { renderApp } from "../support/render";

const DONOR_SIGNUP = "POST /api/profiles/donor";
const field = (label: string) => screen.getByLabelText<HTMLInputElement>(label);
const asked = (api: FakeApi) => api.requests().map(({ key }) => key);

function control(name: string, role: "button" | "checkbox" = "button") {
  return screen.getByRole(role, { name });
}

it("a donor signs up with CEP, phone and causes", async () => {
  const donor: Profile = {
    ...JOANA,
    role: "donor",
    postal_code: "01310200",
    phone: "91988887777",
    preferred_causes: ["animals", "health"],
  };
  const { user, api } = renderApp("/", asNewcomer(), {
    [DONOR_SIGNUP]: { status: 201, body: donor },
    "GET /api/intents/me": { status: 200, body: [] },
    "GET /api/notifications/unread-count": { status: 200, body: { count: 0 } },
  });

  await user.click(await screen.findByRole("button", { name: "Continuar" }));
  expect(screen.getByText("Passo 3 de 3")).toBeTruthy();
  expect(field("CEP").getAttribute("aria-describedby")).toBeNull();
  expect(field("Telefone").getAttribute("aria-describedby")).toBeNull();
  await user.type(field("CEP"), "01310200");
  await user.type(field("Telefone"), "(91) 98888-7777");
  await user.tab();
  expect(field("CEP").value).toBe("01310-200");
  expect(field("DDD").value).toBe("91");
  expect(field("Telefone").value).toBe("98888-7777");
  await user.click(control("Animais", "checkbox"));
  await user.click(control("Idosos", "checkbox"));
  await user.click(control("Saúde", "checkbox"));
  await user.click(control("Idosos", "checkbox"));
  await user.click(control("Concluir cadastro"));

  expect(await screen.findByRole("heading", { name: "Olá, Joana Pereira" })).toBeTruthy();
  expect(api.sent(DONOR_SIGNUP)).toEqual([
    { postal_code: "01310-200", phone: "91988887777", preferred_causes: ["animals", "health"] },
  ]);
});

it("asks for the whole phone and lets the newcomer log in instead", async () => {
  const { user, api } = renderApp("/", asNewcomer(), { "POST /api/auth/logout": { status: 204 } });

  await user.click(await screen.findByRole("button", { name: "Continuar" }));
  await user.type(field("CEP"), "01310200");
  await user.click(control("Concluir cadastro"));
  await user.type(field("Telefone"), "999990000");
  await user.click(control("Concluir cadastro"));
  await user.clear(field("Telefone"));
  await user.type(field("DDD"), "11");
  await user.click(control("Concluir cadastro"));

  expect(screen.getByRole("heading", { name: "Local e Contato" })).toBeTruthy();
  expect(asked(api)).toEqual(["GET /api/profiles/me"]);
  await user.click(control("Faça login"));
  expect(await screen.findByRole("heading", { name: "Entrar" })).toBeTruthy();
  expect(asked(api)).toEqual(["GET /api/profiles/me", "POST /api/auth/logout"]);
});

it("shows why the signup was refused, then that it expired", async () => {
  const detail = "O CEP 69900000 não tem uma localização conhecida. Informe um CEP próximo.";
  const { user } = renderApp("/", asNewcomer(), {
    [DONOR_SIGNUP]: [{ status: 422, body: { detail } }, { status: 401 }],
  });

  await user.click(await screen.findByRole("button", { name: "Continuar" }));
  await user.type(field("CEP"), "69900-000");
  await user.type(field("DDD"), "68");
  await user.type(field("Telefone"), "987654321");
  await user.click(control("Concluir cadastro"));

  expect((await screen.findByRole("alert")).textContent).toBe(detail);
  expect(field("CEP").value).toBe("69900-000");
  expect(control("Concluir cadastro").hasAttribute("disabled")).toBe(false);
  await user.click(control("Concluir cadastro"));

  expect(await screen.findByRole("link", { name: "Entrar com o Google" })).toBeTruthy();
});

it("keeps a CEP and a phone with extra digits as typed", async () => {
  const { user } = renderApp("/", asNewcomer());

  await user.click(await screen.findByRole("button", { name: "Continuar" }));
  await user.type(field("CEP"), "013102009");
  await user.type(field("DDD"), "11");
  await user.type(field("Telefone"), "5591988887777");
  await user.tab();

  expect(field("CEP").value).toBe("013102009");
  expect(field("DDD").value).toBe("11");
  expect(field("Telefone").value).toBe("5591988887777");
});
