import { screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { daysAgo, minutesAgo } from "../support/dates";
import { offline, type Routes } from "../support/fakeApi";
import { intent } from "../support/fixtures";
import { asDonor, asManager, INSTITUTION } from "../support/people";
import { renderApp } from "../support/render";

const INTENTS = [
  intent(1, "registered", { created_at: minutesAgo(60) }),
  intent(2, "delivered", { created_at: minutesAgo(120) }),
  intent(3, "received", { created_at: daysAgo(3) }),
  intent(4, "cancelled", { created_at: daysAgo(10) }),
];
const OTHER_INSTITUTION = { ...INSTITUTION, id: 2 };

interface Row {
  label: string;
  session: Routes;
  routes: Routes;
  panel: string;
  summary: [string, string][];
  menu: string[];
}

const rows: Row[] = [
  {
    label: "donor",
    session: asDonor(),
    // oldest first, so the page has to sort them
    routes: { "GET /api/intents/me": { status: 200, body: [...INTENTS].reverse() } },
    panel: "Painel do doador",
    summary: [
      ["Doações registradas", "4"],
      ["Em andamento", "1"],
      ["Entregues ou recebidas", "2"],
    ],
    menu: ["Início", "Meu perfil", "Buscar instituições", "Minhas doações", "Sair"],
  },
  {
    label: "manager",
    session: asManager(),
    routes: {
      "GET /api/institutions/me": { status: 200, body: [INSTITUTION, OTHER_INSTITUTION] },
      "GET /api/institutions/1/intents": { status: 200, body: INTENTS.slice(0, 2) },
      "GET /api/institutions/2/intents": { status: 200, body: INTENTS.slice(2) },
    },
    panel: "Painel da instituição",
    summary: [
      ["Interesses recebidos", "4"],
      ["Aguardando contato", "1"],
      ["Doações recebidas", "1"],
    ],
    menu: ["Início", "Meu perfil", "Minhas instituições", "Interesses recebidos", "Sair"],
  },
];

it.each(rows)("summarizes the intents of each role ($label)", async (row) => {
  renderApp("/", row.session, row.routes);

  expect(await screen.findByText(row.panel)).toBeTruthy();
  const summary = within(await screen.findByRole("region", { name: "Resumo das doações" }));
  for (const [label, value] of row.summary) {
    expect((await summary.findByText(label)).nextElementSibling?.textContent).toBe(value);
  }
  const items = within(screen.getByRole("list")).getAllByRole("listitem");
  const status = /^(Registrada|Entregue|Recebida|Cancelada)$/;
  expect(items.map((item) => within(item).getByText(status).textContent)).toEqual([
    "Registrada",
    "Entregue",
    "Recebida",
  ]);
  const links = screen.getByRole("navigation").querySelectorAll("a, button");
  expect(Array.from(links, (link) => link.textContent)).toEqual(row.menu);
});

it("shows the load error instead of an empty summary", async () => {
  renderApp("/", asDonor(), { "GET /api/intents/me": offline() });

  expect((await screen.findByRole("alert")).textContent).toBe(
    "Não foi possível falar com o servidor. Verifique sua conexão.",
  );
  expect(screen.queryByRole("heading", { name: "Seu resumo" })).toBeNull();
  expect(screen.queryByRole("heading", { name: "Atividade recente" })).toBeNull();
});
