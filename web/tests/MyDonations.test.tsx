import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DONOR_SESSION, MANAGER_SESSION, mockFetch, renderApp, requestsMade } from "./helpers";
import { buttonsIn, CONFLICT, CONTACT, INTENT } from "./intents";

const CARD = "Doação para Instituição";
const SCHEDULED = {
  ...INTENT,
  status: "delivery_scheduled",
  message: "Posso entregar amanhã.",
  contacted_at: new Date(2026, 10, 26, 12).toISOString(),
  scheduled_for: new Date(2030, 0, 2, 10, 0).toISOString(),
};

function openPage(intents: unknown[], responses: Parameters<typeof mockFetch>[0] = {}) {
  const fetchMock = mockFetch({
    ...DONOR_SESSION,
    "GET /api/intents/me": { body: intents },
    "GET /api/intents/10/contact": { body: CONTACT },
    "GET /api/intents/11/contact": { body: CONTACT },
    ...responses,
  });
  return { fetchMock, user: renderApp("/minhas-doacoes") };
}

async function steps(): Promise<string[]> {
  const timeline = await screen.findByRole("list", { name: "Linha do tempo" });
  return within(timeline)
    .getAllByRole("listitem")
    .map((step) => step.textContent);
}

describe("MyDonations", () => {
  it("shows the timeline with the dates and the allowed donor actions", async () => {
    openPage([SCHEDULED]);

    expect(await screen.findByRole("heading", { name: "Instituição" })).toBeTruthy();
    expect(screen.getByText("Necessidade: Cobertores")).toBeTruthy();
    expect(screen.getByText("Posso entregar amanhã.")).toBeTruthy();
    expect(screen.getByText("Status: Entrega agendada")).toBeTruthy();
    const contactLink = await screen.findByRole("link", { name: "Falar com a instituição" });
    expect(contactLink.getAttribute("href")).toBe(
      "https://wa.me/551120000000?text=Ol%C3%A1!%20Quero%20falar%20sobre%20Cobertores.",
    );
    expect(contactLink.getAttribute("target")).toBe("_blank");
    expect(await steps()).toEqual([
      "Registrada25/11/2026",
      "Em contato26/11/2026",
      "Entrega agendada02/01/2030, 10:00",
      "Entregue",
      "Recebida",
    ]);
    const current = screen.getByRole("listitem", { current: "step" });
    expect(current.textContent).toBe("Entrega agendada02/01/2030, 10:00");
    expect(buttonsIn(CARD)).toEqual(["Marcar como entregue", "Cancelar"]);
  });

  it("shows a disabled contact button when the institution has no phone", async () => {
    openPage([INTENT], {
      "GET /api/intents/10/contact": { body: { ...CONTACT, phone: null } },
    });

    expect(await screen.findByRole("button", { name: "Falar com a instituição" })).toHaveProperty(
      "disabled",
      true,
    );
    await waitFor(() =>
      expect(screen.getByRole("status").textContent).toBe(
        "Não há telefone cadastrado para este contato.",
      ),
    );
  });

  it("keeps only the reached steps of a cancelled donation", async () => {
    const cancelled = {
      ...INTENT,
      status: "cancelled",
      contacted_at: new Date(2026, 10, 26, 12).toISOString(),
      cancelled_at: new Date(2026, 10, 27, 12).toISOString(),
    };
    openPage([cancelled]);

    expect(await steps()).toEqual([
      "Registrada25/11/2026",
      "Em contato26/11/2026",
      "Cancelada27/11/2026",
    ]);
    expect(buttonsIn(CARD)).toEqual([]);
  });

  it("marks the donation as delivered", async () => {
    const delivered = {
      ...SCHEDULED,
      status: "delivered",
      delivered_at: new Date(2030, 0, 2, 15).toISOString(),
    };
    const { fetchMock, user } = openPage([SCHEDULED], {
      "POST /api/intents/10/deliver": { body: delivered },
    });

    await user.click(await screen.findByRole("button", { name: "Marcar como entregue" }));

    expect((await steps())[3]).toBe("Entregue02/01/2030");
    expect(buttonsIn(CARD)).toEqual([]);
    expect(requestsMade(fetchMock)).toContain("POST /api/intents/10/deliver");
  });

  it("cancels the donation after the confirmation", async () => {
    const cancelled = {
      ...INTENT,
      status: "cancelled",
      cancelled_at: new Date(2026, 10, 27, 12).toISOString(),
    };
    const { user } = openPage([INTENT], {
      "POST /api/intents/10/cancel": { body: cancelled },
    });

    await user.click(await screen.findByRole("button", { name: "Cancelar" }));
    const dialog = screen.getByRole("alertdialog", { name: "Cancelar doação?" });
    await user.click(within(dialog).getByRole("button", { name: "Cancelar doação" }));

    expect(await steps()).toEqual(["Registrada25/11/2026", "Cancelada27/11/2026"]);
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("shows a refused change once, until another change succeeds", async () => {
    const other = {
      ...SCHEDULED,
      id: 11,
      institution: { ...INTENT.institution, trade_name: "Outra" },
    };
    const { user } = openPage([SCHEDULED, other], {
      "POST /api/intents/10/deliver": CONFLICT,
      "POST /api/intents/11/cancel": { body: { ...other, status: "cancelled" } },
    });

    const card = await screen.findByRole("listitem", { name: CARD });
    await user.click(within(card).getByRole("button", { name: "Marcar como entregue" }));

    expect((await screen.findByRole("alert")).textContent).toBe(CONFLICT.body.detail);
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    const otherCard = screen.getByRole("listitem", { name: "Doação para Outra" });
    await user.click(within(otherCard).getByRole("button", { name: "Cancelar" }));
    await user.click(screen.getByRole("button", { name: "Cancelar doação" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(buttonsIn("Doação para Outra")).toEqual([]);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("keeps the page restricted to donors", async () => {
    mockFetch({ ...MANAGER_SESSION, "GET /api/institutions/me": { body: [] } });

    renderApp("/minhas-doacoes");

    expect(await screen.findByRole("heading", { name: "Olá, Maria Silva" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Minhas doações" })).toBeNull();
  });
});
