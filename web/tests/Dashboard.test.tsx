import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  DONOR_SESSION,
  INSTITUTION,
  MANAGER_SESSION,
  mockFetch,
  mockNetworkFailure,
  renderApp,
  VISITOR,
} from "./helpers";
import { INTENT } from "./intents";

const NO_INTENTS = { "GET /api/intents/me": { body: [] } };
const INTENTS = ["registered", "delivered", "received", "cancelled"].map((status, index) => ({
  ...INTENT,
  id: index + 1,
  status,
}));

async function stat(label: string): Promise<string | null> {
  const summary = await screen.findByRole("region", { name: "Resumo das doações" });
  return (await within(summary).findByText(label)).nextElementSibling?.textContent ?? null;
}

describe("Dashboard", () => {
  it("shows the donor dashboard, its actions and the donation counts", async () => {
    mockFetch({ ...DONOR_SESSION, "GET /api/intents/me": { body: INTENTS } });

    renderApp("/");

    expect(await screen.findByRole("heading", { name: "Olá, Maria Silva" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Encontrar instituições" })).toBeTruthy();
    expect(await stat("Doações registradas")).toBe("4");
    expect(await stat("Em andamento")).toBe("1");
    expect(await stat("Entregues ou recebidas")).toBe("2");
  });

  it("counts only the confirmed receipts as received for a manager", async () => {
    mockFetch({
      ...MANAGER_SESSION,
      "GET /api/institutions/me": { body: [INSTITUTION] },
      "GET /api/institutions/1/intents": { body: INTENTS },
    });

    renderApp("/");

    expect(await screen.findByText("Painel da instituição")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Cadastrar instituição" })).toBeTruthy();
    expect(await stat("Interesses recebidos")).toBe("4");
    expect(await stat("Aguardando contato")).toBe("1");
    expect(await stat("Doações recebidas")).toBe("1");
  });

  it("shows the load error without an empty summary", async () => {
    mockFetch({ ...MANAGER_SESSION, "GET /api/institutions/me": { status: 500 } });

    renderApp("/");

    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Seu resumo" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Atividade recente" })).toBeNull();
  });

  it("sends a visitor to the login page", async () => {
    mockFetch(VISITOR);

    renderApp("/");

    expect(await screen.findByRole("link", { name: "Entrar com o Google" })).toBeTruthy();
  });

  it("treats a failed session check as a visitor", async () => {
    mockNetworkFailure();

    renderApp("/");

    expect(await screen.findByRole("link", { name: "Entrar com o Google" })).toBeTruthy();
  });

  it("sends unknown routes to the dashboard", async () => {
    mockFetch({ ...DONOR_SESSION, ...NO_INTENTS });

    renderApp("/unknown");

    expect(await screen.findByRole("heading", { name: "Olá, Maria Silva" })).toBeTruthy();
    expect(await screen.findByText("Suas doações aparecerão aqui.")).toBeTruthy();
  });
});
