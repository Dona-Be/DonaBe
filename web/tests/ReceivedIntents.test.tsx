import { fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { DonationIntentStatus } from "../src/api/intents";
import {
  bodySent,
  DONOR_SESSION,
  INSTITUTION,
  MANAGER_SESSION,
  mockFetch,
  renderApp,
  requestsMade,
} from "./helpers";
import { buttonsIn, CONFLICT, CONTACT, contactsLoaded, INTENT, NO_PHONE } from "./intents";

const SCHEDULED_FOR = new Date(2030, 0, 2, 10, 0).toISOString();
const CONTACTS = [1, 2, 3, 4, 5].map((id) => `GET /api/intents/${String(id)}/contact`);

function intent(id: number, status: DonationIntentStatus) {
  return { ...INTENT, id, status };
}

function openPage(intents: unknown[], responses: Parameters<typeof mockFetch>[0] = {}) {
  const fetchMock = mockFetch({
    ...MANAGER_SESSION,
    "GET /api/institutions/me": { body: [INSTITUTION] },
    "GET /api/institutions/1/intents": { body: intents },
    ...Object.fromEntries(CONTACTS.map((key) => [key, { body: CONTACT }])),
    ...responses,
  });
  return { fetchMock, user: renderApp("/interesses-recebidos") };
}

async function click(card: string, name: string) {
  const item = await screen.findByRole("listitem", { name: card });
  await userEvent.click(within(item).getByRole("button", { name }));
}

describe("ReceivedIntents", () => {
  it("shows the need, the status and only the actions allowed by each status", async () => {
    const statuses = ["registered", "in_contact", "delivery_scheduled", "delivered", "received"];
    const { fetchMock } = openPage([
      ...statuses.map((status, index) => intent(index + 1, status as DonationIntentStatus)),
      { ...intent(6, "cancelled"), scheduled_for: SCHEDULED_FOR },
    ]);

    expect(await screen.findByRole("heading", { name: "Interesses recebidos" })).toBeTruthy();
    expect(screen.getAllByRole("heading", { name: "Cobertores" })).toHaveLength(6);
    expect(await screen.findAllByRole("link", { name: "Falar com o doador" })).toHaveLength(5);
    expect(buttonsIn("Interesse 1")).toEqual(["Em contato", "Cancelar"]);
    expect(buttonsIn("Interesse 2")).toEqual(["Agendar entrega", "Cancelar"]);
    expect(buttonsIn("Interesse 3")).toEqual(["Cancelar"]);
    expect(buttonsIn("Interesse 4")).toEqual(["Confirmar recebimento"]);
    expect(buttonsIn("Interesse 5")).toEqual([]);
    expect(buttonsIn("Interesse 6")).toEqual([]);
    expect(contactsLoaded(fetchMock)).toEqual(CONTACTS);
    expect(screen.getByText("Status: Entrega agendada")).toBeTruthy();
    expect(screen.getByText("Entrega agendada para 02/01/2030, 10:00")).toBeTruthy();
  });

  it("filters the interests by status", async () => {
    const { user } = openPage([intent(1, "registered"), intent(2, "delivered")]);

    await user.click(await screen.findByRole("button", { name: "Entregue 1" }));

    expect(screen.queryByRole("listitem", { name: "Interesse 1" })).toBeNull();
    expect(screen.getByRole("listitem", { name: "Interesse 2" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Todos 2" }));
    expect(screen.getByRole("listitem", { name: "Interesse 1" })).toBeTruthy();
  });

  it("starts the contact and confirms the receipt", async () => {
    const { fetchMock } = openPage([intent(1, "registered"), intent(2, "delivered")], {
      "POST /api/intents/1/contact": { body: intent(1, "in_contact") },
      "POST /api/intents/2/receive": { body: intent(2, "received") },
    });

    await click("Interesse 1", "Em contato");
    expect(await screen.findByText("Status: Em contato")).toBeTruthy();
    await click("Interesse 2", "Confirmar recebimento");

    expect(await screen.findByText("Status: Recebida")).toBeTruthy();
    expect(buttonsIn("Interesse 1")).toEqual(["Agendar entrega", "Cancelar"]);
    expect(requestsMade(fetchMock)).toContain("POST /api/intents/2/receive");
  });

  it("schedules the delivery for the chosen date and time", async () => {
    const scheduled = { ...intent(1, "delivery_scheduled"), scheduled_for: SCHEDULED_FOR };
    const { fetchMock, user } = openPage([intent(1, "in_contact")], {
      "POST /api/intents/1/schedule": { body: scheduled },
    });

    await click("Interesse 1", "Agendar entrega");
    fireEvent.change(screen.getByLabelText("Data da entrega"), {
      target: { value: "2030-01-02T10:00" },
    });
    await user.click(screen.getByRole("button", { name: "Agendar entrega" }));

    expect(await screen.findByText("Entrega agendada para 02/01/2030, 10:00")).toBeTruthy();
    await screen.findByRole("link", { name: "Falar com o doador" });
    expect(buttonsIn("Interesse 1")).toEqual(["Cancelar"]);
    expect(bodySent(fetchMock, "POST /api/intents/1/schedule")).toEqual({
      scheduled_for: SCHEDULED_FOR,
    });
  });

  it("does not send a past date and goes back to the actions", async () => {
    const { fetchMock, user } = openPage([intent(1, "in_contact")], { [CONTACTS[0]]: NO_PHONE });

    await click("Interesse 1", "Agendar entrega");
    expect(screen.queryByText("Falar com o doador")).toBeNull();
    fireEvent.change(screen.getByLabelText("Data da entrega"), {
      target: { value: "2020-01-02T10:00" },
    });
    await user.click(screen.getByRole("button", { name: "Agendar entrega" }));
    expect(requestsMade(fetchMock)).not.toContain("POST /api/intents/1/schedule");

    await user.click(screen.getByRole("button", { name: "Voltar" }));
    expect(await screen.findByText("O doador não cadastrou telefone.")).toBeTruthy();
    expect(buttonsIn("Interesse 1")).toEqual(["Falar com o doador", "Agendar entrega", "Cancelar"]);
  });

  it("cancels after the confirmation and clears an earlier refusal", async () => {
    const { user } = openPage([intent(1, "registered")], {
      "POST /api/intents/1/contact": CONFLICT,
      "POST /api/intents/1/cancel": { body: intent(1, "cancelled") },
    });

    await click("Interesse 1", "Em contato");
    expect((await screen.findByRole("alert")).textContent).toBe(CONFLICT.body.detail);
    await click("Interesse 1", "Cancelar");
    const dialog = screen.getByRole("alertdialog", { name: "Cancelar interesse?" });
    expect(within(dialog).getByText("Deseja cancelar o interesse em Cobertores?")).toBeTruthy();
    expect(within(dialog).queryByRole("alert")).toBeNull();
    await user.click(within(dialog).getByRole("button", { name: "Cancelar interesse" }));

    expect(await screen.findByText("Status: Cancelada")).toBeTruthy();
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("keeps the page restricted to managers", async () => {
    mockFetch({ ...DONOR_SESSION, "GET /api/intents/me": { body: [] } });

    renderApp("/interesses-recebidos");

    expect(await screen.findByRole("heading", { name: "Olá, Maria Silva" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Interesses recebidos" })).toBeNull();
  });
});
