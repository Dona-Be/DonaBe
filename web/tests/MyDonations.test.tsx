import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DONOR, mockFetch, renderApp } from "./helpers";

const intent = {
  id: 10,
  status: "delivery_scheduled",
  message: "Posso entregar amanhã.",
  need_id: 1,
  need_title: "Cobertores",
  institution: { id: 1, legal_name: "Instituição Legal", trade_name: "Instituição" },
  donor_id: 2,
  contacted_at: "2026-11-27T10:00:00Z",
  scheduled_for: "2026-11-30T10:00:00Z",
  delivered_at: null,
  received_at: null,
  cancelled_at: null,
  cancelled_by: null,
  created_at: "2026-11-29T10:00:00Z",
};

describe("MyDonations", () => {
  it("shows the timeline and allowed donor actions", async () => {
    mockFetch({
      "GET /api/profiles/me": { body: DONOR },
      "GET /api/intents/me": { body: [intent] },
    });

    renderApp("/minhas-doacoes");

    expect(await screen.findByRole("heading", { name: "Minhas doações" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Instituição" })).toBeTruthy();
    expect(screen.getByText("Necessidade de cobertores")).toBeTruthy();
    expect(screen.getByRole("list", { name: "Linha do tempo" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Marcar como entregue" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Cancelar" })).toBeTruthy();
  });

  it("keeps the page restricted to donors", async () => {
    mockFetch({
      "GET /api/profiles/me": {
        body: { ...DONOR, role: "manager" },
      },
    });

    renderApp("/minhas-doacoes");

    expect(await screen.findByRole("heading", { name: "Olá, Maria Silva" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Minhas doações" })).toBeNull();
  });
});
