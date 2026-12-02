import { screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { dayText, daysAgo, minutesAgo } from "../support/dates";
import { held } from "../support/fakeApi";
import { need } from "../support/fixtures";
import { button, card, dialog, field, filter, MINE, openNeeds, outside } from "../support/needs";
import { asManager } from "../support/people";
import { renderApp } from "../support/render";

const CREATE = "POST /api/institutions/1/needs";
const EDIT = "PATCH /api/needs/7";
const FULFILL = "POST /api/needs/7/fulfill";
const BLANKETS = need(7, "Cobertores");

it("publishes the first need", async () => {
  const rice = need(10, "Arroz", { description: "Tipo 1.", quantity: "5 kg" });
  const { user, api } = openNeeds([], { [CREATE]: { status: 201, body: rice } }, "/instituicoes");
  const empty = { name: "Nenhuma necessidade publicada ainda" };

  await user.click(await screen.findByRole("link", { name: "Necessidades" }));
  const title = { level: 1, name: "Necessidades – Aacd Ibirapuera" };
  expect(await screen.findByRole("heading", title)).toBeTruthy();
  expect(screen.getByRole("heading", empty)).toBeTruthy();
  expect(screen.queryByRole("group", { name: "Filtrar por status" })).toBeNull();
  await user.click(button("Nova necessidade"));
  expect(screen.queryByRole("heading", empty)).toBeNull();
  await user.click(button("Cancelar"));
  expect(screen.getByRole("heading", empty)).toBeTruthy();
  await user.click(button("Nova necessidade"));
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

  await user.click(await screen.findByRole("button", { name: "Editar" }));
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

it("asks before marking a need as fulfilled", async () => {
  const closedAt = minutesAgo(0);
  const fulfilled = need(7, "Cobertores", { status: "fulfilled", closed_at: closedAt });
  const { user, api } = openNeeds([BLANKETS], { [FULFILL]: { status: 200, body: fulfilled } });
  const opener = await screen.findByRole("button", { name: "Marcar como atendida" });

  await user.click(opener);
  const asked = dialog("Marcar como atendida?");
  const back = asked.getByRole("button", { name: "Voltar" });
  expect(asked.getByText("“Cobertores” deixa de aparecer para os doadores.")).toBeTruthy();
  expect(document.activeElement).toBe(back);
  await user.tab({ shift: true });
  expect(document.activeElement).toBe(asked.getByRole("button", { name: "Marcar como atendida" }));
  await user.tab();
  expect(document.activeElement).toBe(back);
  await user.click(outside());
  expect(screen.getByRole("alertdialog")).toBeTruthy();
  await user.click(back);
  expect(screen.queryByRole("alertdialog")).toBeNull();
  expect(document.activeElement).toBe(opener);
  expect(api.sent(FULFILL)).toEqual([]);
  await user.click(opener);
  await user.click(dialog().getByRole("button", { name: "Marcar como atendida" }));
  const notice = await screen.findByRole("status");
  expect(notice.textContent).toBe("“Cobertores” foi marcada como atendida.");
  expect(document.activeElement).toBe(notice);
  expect(api.sent(FULFILL)).toHaveLength(1);
  expect(filter(/^Abertas/).textContent).toBe("Abertas 0");
  await user.click(filter(/^Atendidas/));
  expect(card("Cobertores").getByText(`Atendida em ${dayText(closedAt)}`)).toBeTruthy();
});

it("locks the dialog and shows why closing failed", async () => {
  const detail = "Apenas necessidades abertas podem mudar de status.";
  const close = held();
  const { user } = openNeeds([BLANKETS], { "POST /api/needs/7/close": close });

  await user.click(await screen.findByRole("button", { name: "Encerrar" }));
  const asked = dialog("Encerrar necessidade?");
  await user.click(asked.getByRole("button", { name: "Encerrar" }));
  await user.keyboard("{Escape}");
  expect(screen.getByRole("alertdialog")).toBeTruthy();
  expect(asked.getByRole("button", { name: "Voltar" }).hasAttribute("disabled")).toBe(true);
  expect(asked.getByRole("button", { name: "Encerrar" }).hasAttribute("disabled")).toBe(true);
  await close.release({ status: 409, body: { detail } });
  expect((await asked.findByRole("alert")).textContent).toBe(detail);
  await user.keyboard("{Escape}");
  expect(screen.queryByRole("alertdialog")).toBeNull();
  expect(filter(/^Abertas/).textContent).toBe("Abertas 1");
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
