import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MANAGER, mockFetch, renderApp } from "./helpers";

const intent = {
  id: 10,
  status: "registered",
  message: null,
  need_id: 1,
  need_title: "Cobertores",
  institution: { id: 1, legal_name: "Instituição Legal", trade_name: "Instituição" },
  donor_id: 2,
  contacted_at: null,
  scheduled_for: null,
  delivered_at: null,
  received_at: null,
  cancelled_at: null,
  cancelled_by: null,
  created_at: "2026-11-29T10:00:00Z",
};

describe("ReceivedIntents", () => {
  it("lists interests and shows only the action allowed by the current status", async () => {
    mockFetch({
      "GET /api/profiles/me": { body: MANAGER },
      "GET /api/institutions/me": { body: [{ id: 1, trade_name: "Instituição" }] },
      "GET /api/institutions/1/intents": { body: [intent] },
    });

    renderApp("/interesses-recebidos");

    expect(await screen.findByRole("heading", { name: "Interesses recebidos" })).toBeTruthy();
    expect(screen.getByRole("list", { name: "Lista de interesses" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Cobertores" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Em contato" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Confirmar recebimento" })).toBeNull();
  });

  it("keeps the page restricted to managers", async () => {
    mockFetch({
      "GET /api/profiles/me": { body: { ...MANAGER, role: "donor" } },
    });

    renderApp("/interesses-recebidos");

    expect(await screen.findByRole("heading", { name: "Olá, Maria Silva" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Interesses recebidos" })).toBeNull();
  });
});
