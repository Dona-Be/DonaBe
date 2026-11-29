import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MANAGER, mockFetch, mockNetworkFailure, renderApp, USER, VISITOR } from "./helpers";

describe("Dashboard", () => {
  it("shows the donor dashboard and its main actions", async () => {
    mockFetch({ "GET /api/profiles/me": { body: USER } });

    renderApp("/");

    expect(await screen.findByRole("heading", { name: "Olá, Maria Silva" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Encontrar instituições" })).toBeTruthy();
    expect(screen.getAllByRole("link", { name: "Minhas doações" }).length).toBeGreaterThan(0);
    expect(screen.getByRole("heading", { name: "Seu resumo" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Atividade recente" })).toBeTruthy();
    expect(await screen.findByText("Suas doações aparecerão aqui.")).toBeTruthy();
  });

  it("shows manager actions and received-interest summary", async () => {
    mockFetch({ "GET /api/profiles/me": { body: MANAGER } });

    renderApp("/");

    expect(await screen.findByRole("heading", { name: "Olá, Maria Silva" })).toBeTruthy();
    expect(screen.getByText("Painel da instituição")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Cadastrar instituição" })).toBeTruthy();
    expect(screen.getAllByRole("link", { name: "Interesses recebidos" }).length).toBeGreaterThan(0);
    expect(await screen.findByText("Aguardando contato")).toBeTruthy();
    expect(await screen.findByText("Doações recebidas")).toBeTruthy();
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
    mockFetch({ "GET /api/profiles/me": { body: USER } });

    renderApp("/unknown");

    expect(await screen.findByRole("heading", { name: "Olá, Maria Silva" })).toBeTruthy();
  });
});
