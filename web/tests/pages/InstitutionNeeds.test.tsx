import { screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { dayText, daysAgo } from "../support/dates";
import { need } from "../support/fixtures";
import { button, card, field, filter, MINE, openNeeds } from "../support/needs";
import { asManager } from "../support/people";
import { renderApp } from "../support/render";

const CREATE = "POST /api/institutions/1/needs";
const EDIT = "PATCH /api/needs/7";
const BLANKETS = need(7, "Cobertores");

it("publishes the first need", async () => {
  const rice = need(10, "Arroz", { description: "Tipo 1.", quantity: "5 kg" });
  const { user, api } = openNeeds([], { [CREATE]: { status: 201, body: rice } }, "/instituicoes");
  const empty = { name: "Nenhuma necessidade publicada ainda" };

  await user.click(await screen.findByRole("link", { name: "Necessidades" }));
  expect(await screen.findByRole("heading", { level: 1, name: "Aacd Ibirapuera" })).toBeTruthy();
  expect(screen.getByText("Necessidades")).toBeTruthy();
  expect(screen.getByRole("heading", empty)).toBeTruthy();
  expect(screen.queryByRole("group", { name: "Filtrar por status" })).toBeNull();
  await user.click(button("Nova necessidade"));
  expect(screen.queryByRole("heading", empty)).toBeNull();
  await user.click(button("Cancelar"));
  expect(screen.getByRole("heading", empty)).toBeTruthy();
  await user.click(button("Nova necessidade"));
  const fields = ["Título", "Descrição", "Quantidade (opcional)"].map((label) => field(label));
  expect(fields.map((item) => item.placeholder)).toEqual([
    "Cobertores de casal",
    "Para que serve e como os doadores podem ajudar",
    "20 unidades ou 10 kg",
  ]);
  expect(fields.filter((item) => item.hasAttribute("aria-describedby"))).toEqual([]);
  await user.type(field("Título"), "Arroz");
  await user.type(field("Descrição"), "Tipo 1.");
  await user.type(field("Quantidade (opcional)"), "5 kg");
  await user.click(button("Publicar necessidade"));
  expect((await screen.findByRole("status")).textContent).toBe("“Arroz” foi publicada.");
  expect(document.activeElement).toBe(screen.getByRole("status"));
  expect(api.sent(CREATE)).toEqual([{ title: "Arroz", description: "Tipo 1.", quantity: "5 kg" }]);
  expect(filter(/^Abertas/).getAttribute("aria-pressed")).toBe("true");
  expect(card("Arroz").getByText("Quantidade: 5 kg")).toBeTruthy();
});

it("lists the needs by status", async () => {
  const yesterday = daysAgo(1);
  const { user } = openNeeds([
    need(8, "Fraldas", { quantity: null, status: "fulfilled", closed_at: yesterday }),
    need(9, "Leite em pó", { status: "closed", closed_at: yesterday }),
  ]);

  expect(await screen.findByText("Nenhuma necessidade aberta no momento.")).toBeTruthy();
  expect(filter(/^Abertas/).textContent).toBe("Abertas 0");
  expect(filter(/^Atendidas/).textContent).toBe("Atendidas 1");
  expect(filter(/^Encerradas/).textContent).toBe("Encerradas 1");
  await user.click(filter(/^Atendidas/));
  const fulfilled = card("Fraldas");
  expect(fulfilled.getByText(`Atendida em ${dayText(yesterday)}`)).toBeTruthy();
  expect(fulfilled.queryByText(/^Quantidade/)).toBeNull();
  expect(fulfilled.queryByRole("button")).toBeNull();
  await user.click(filter(/^Encerradas/));
  expect(filter(/^Encerradas/).getAttribute("aria-pressed")).toBe("true");
  expect(card("Leite em pó").getByText(`Encerrada em ${dayText(yesterday)}`)).toBeTruthy();
});

it("edits a need and clears its quantity", async () => {
  const refusal = "Apenas necessidades abertas podem ser editadas.";
  const { user, api } = openNeeds([BLANKETS], {
    [EDIT]: [
      { status: 409, body: { detail: refusal } },
      { status: 200, body: need(7, "Cobertores de casal", { quantity: null }) },
    ],
  });

  await screen.findByRole("article", { name: "Cobertores" });
  const actions = card("Cobertores")
    .getAllByRole("button")
    .map((item) => item.textContent);
  expect(actions).toEqual(["Editar", "Marcar como atendida", "Encerrar"]);
  await user.click(button("Editar"));
  await user.click(button("Cancelar"));
  expect(screen.queryByRole("form", { name: "Editar necessidade" })).toBeNull();
  await user.click(button("Editar"));
  expect(field("Descrição").value).toBe(BLANKETS.description);
  await user.clear(field("Título"));
  await user.type(field("Título"), "Cobertores de casal");
  await user.clear(field("Quantidade (opcional)"));
  await user.click(button("Salvar alterações"));
  expect((await screen.findByRole("alert")).textContent).toBe(refusal);
  await user.click(button("Salvar alterações"));
  expect((await screen.findByRole("status")).textContent).toBe("Alterações salvas.");
  const body = { title: "Cobertores de casal", description: BLANKETS.description, quantity: "" };
  expect(api.sent(EDIT)).toEqual([body, body]);
  expect(card("Cobertores de casal").queryByText(/^Quantidade/)).toBeNull();
});

it("does not open another manager's needs", async () => {
  const { api } = renderApp("/instituicoes/2/necessidades", asManager(), MINE);

  expect((await screen.findByRole("alert")).textContent).toBe(
    "Instituição não encontrada entre as suas instituições.",
  );
  expect(screen.getByRole("link", { name: "Voltar para minhas instituições" })).toBeTruthy();
  const asked = api.requests().map(({ key }) => key);
  expect(asked).toContain("GET /api/institutions/me");
  expect(asked.filter((key) => key.endsWith("/needs"))).toEqual([]);
});
