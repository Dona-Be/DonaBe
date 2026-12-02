import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { DonationIntent } from "../src/api/intents";
import { mockFetch, renderApp } from "./helpers";
import { cancelled, CONFLICT, CONTACT, INTENT } from "./intents";
import { count, DONOR_SESSION, FIRST_PAGE, notification, UNREAD_COUNT } from "./notifications";

type Responses = Parameters<typeof mockFetch>[0];

const MINE = "GET /api/intents/me";
const CONTACTED = notification(1, {
  donation_intent_id: INTENT.id,
  message: "Sua doação para a necessidade Cobertores mudou para Em contato.",
});
const OTHER: DonationIntent = {
  ...INTENT,
  id: 11,
  status: "delivery_scheduled",
  institution: { ...INTENT.institution, trade_name: "Outra" },
  contacted_at: new Date(2026, 10, 26, 12).toISOString(),
  scheduled_for: new Date(2030, 0, 2, 10, 0).toISOString(),
};

function openPage(mine: Responses[string]) {
  const responses: Responses = {
    ...DONOR_SESSION,
    [UNREAD_COUNT]: count(1),
    [FIRST_PAGE]: { body: [CONTACTED] },
    "POST /api/notifications/1/read": { status: 204 },
    [MINE]: mine,
    "GET /api/intents/10/contact": { body: CONTACT },
    "GET /api/intents/11/contact": { body: CONTACT },
  };
  mockFetch(responses);
  return { responses, user: renderApp("/minhas-doacoes") };
}

describe("MyDonations refresh", () => {
  it("reloads the statuses when a notification is opened on the page", async () => {
    const { responses, user } = openPage({ body: [INTENT] });
    expect(await screen.findByText("Status: Registrada")).toBeTruthy();
    const contacted = { ...INTENT, status: "in_contact", contacted_at: INTENT.created_at };
    responses[MINE] = { body: [contacted] };

    await user.click(screen.getByRole("button", { name: /^Notificações/ }));
    await user.click(await screen.findByRole("link", { name: /Em contato/ }));

    expect(await screen.findByText("Status: Em contato")).toBeTruthy();
  });

  it("drops a failed load once a notification reloads the donations", async () => {
    const { responses, user } = openPage({ status: 500, body: { detail: "Falhou." } });
    expect((await screen.findByRole("alert")).textContent).toBe("Falhou.");
    responses[MINE] = { body: [INTENT] };

    await user.click(screen.getByRole("button", { name: /^Notificações/ }));
    await user.click(await screen.findByRole("link", { name: /Em contato/ }));

    expect(await screen.findByText("Status: Registrada")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("reloads the donations after a refused delivery", async () => {
    const { responses, user } = openPage({ body: [OTHER] });
    const button = await screen.findByRole("button", { name: "Marcar como entregue" });
    mockFetch({
      ...responses,
      [MINE]: { body: [cancelled(OTHER, "manager")] },
      "POST /api/intents/11/deliver": CONFLICT,
    });

    await user.click(button);

    expect(await screen.findByText("Status: Cancelada")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Marcar como entregue" })).toBeNull();
    expect(screen.getAllByRole("alert").map((alert) => alert.textContent)).toEqual([
      CONFLICT.body.detail,
    ]);
  });

  it("moves the focus to the status of the cancelled donation", async () => {
    const { responses, user } = openPage({ body: [INTENT] });
    responses["POST /api/intents/10/cancel"] = { body: cancelled(INTENT, "donor") };

    await user.click(await screen.findByRole("button", { name: "Cancelar" }));
    await user.click(screen.getByRole("button", { name: "Cancelar doação" }));

    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(document.activeElement?.textContent).toBe("Status: Cancelada");
  });
});
