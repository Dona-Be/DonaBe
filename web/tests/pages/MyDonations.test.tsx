import { screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { bell, count, NOTIFICATIONS, openPanel, page, UNREAD_COUNT } from "../support/bell";
import { dayText, dayTimeText, daysAgo, minutesAgo, tomorrowAt } from "../support/dates";
import {
  buttonsIn,
  CONFLICT,
  currentStep,
  intentCard,
  MY_INTENTS,
  NO_PHONE,
  stepsOf,
  WITH_PHONE,
} from "../support/donations";
import { intent, notification } from "../support/fixtures";
import { asDonor, asManager } from "../support/people";
import { renderApp } from "../support/render";

const SERVER_FAILURE = "O servidor não conseguiu concluir a operação. Tente novamente.";
const ONE = "Doação para Instituição";
const TWO = "Doação para Outra";
const THREE = "Doação para Terceira";
const CONTACT = "Contatar instituição";
const STEPS = "Andamento da doação";
const PLAN = {
  created_at: daysAgo(2),
  contacted_at: daysAgo(1),
  scheduled_for: tomorrowAt(10).toISOString(),
};

it("follows the donations and changes them", async () => {
  const now = minutesAgo(0);
  const other = { id: 2, legal_name: "Outra Legal", trade_name: "Outra" };
  const third = { id: 3, legal_name: "Terceira Legal", trade_name: "Terceira" };
  const first = intent(10, "delivery_scheduled", { ...PLAN, message: "Posso entregar amanhã." });
  const second = intent(11, "delivery_scheduled", { ...PLAN, institution: other });
  const last = intent(12, "in_contact", { ...PLAN, institution: third, scheduled_for: null });
  const delivered = { ...first, status: "delivered", delivered_at: now };
  const refused = { ...second, status: "cancelled", cancelled_at: now, cancelled_by: "manager" };
  const cancelled = { ...last, status: "cancelled", cancelled_at: now, cancelled_by: "donor" };
  const { user, api } = renderApp("/minhas-doacoes", asDonor(), {
    [MY_INTENTS]: [
      { status: 200, body: [first, second, last] },
      { status: 200, body: [delivered, refused, last] },
    ],
    "GET /api/intents/10/contact": WITH_PHONE,
    "GET /api/intents/11/contact": NO_PHONE,
    "GET /api/intents/12/contact": NO_PHONE,
    "POST /api/intents/10/deliver": { status: 200, body: delivered },
    "POST /api/intents/11/deliver": CONFLICT,
    "POST /api/intents/12/cancel": { status: 200, body: cancelled },
  });

  await screen.findByRole("listitem", { name: ONE });
  expect(intentCard(ONE).getByText("Necessidade: Cobertores")).toBeTruthy();
  expect(intentCard(ONE).queryByText("Posso entregar amanhã.")).toBeNull();
  expect(intentCard(ONE).queryByText(/^Status/)).toBeNull();
  expect(await intentCard(ONE).findByRole("link", { name: CONTACT })).toBeTruthy();
  const reached = [
    `Registrada${dayText(PLAN.created_at)}`,
    `Em contato${dayText(PLAN.contacted_at)}`,
    `Entrega agendada${dayTimeText(PLAN.scheduled_for)}`,
  ];
  expect(stepsOf(ONE)).toEqual([...reached, "Entregue", "Recebida"]);
  expect(currentStep(ONE)).toBe(reached[2]);
  await user.click(intentCard(ONE).getByRole("button", { name: "Marcar como entregue" }));
  expect(await intentCard(ONE).findByText(dayText(now))).toBeTruthy();
  expect(currentStep(ONE)).toBe(`Entregue${dayText(now)}`);
  expect(stepsOf(ONE)[4]).toBe("Recebida");
  expect(buttonsIn(ONE)).toEqual([]);
  expect(intentCard(ONE).getByRole("link", { name: CONTACT })).toBeTruthy();
  expect(intentCard(TWO).getByText("A instituição não cadastrou telefone.")).toBeTruthy();
  await user.click(intentCard(TWO).getByRole("button", { name: "Marcar como entregue" }));
  expect(await intentCard(TWO).findByText(`Cancelada em ${dayText(now)}`)).toBeTruthy();
  expect(intentCard(TWO).queryByRole("list", { name: STEPS })).toBeNull();
  expect(buttonsIn(TWO)).toEqual([]);
  const alerts = screen.getAllByRole("alert").map(({ textContent }) => textContent);
  expect(alerts).toEqual([CONFLICT.body.detail]);
  await user.click(intentCard(THREE).getByRole("button", { name: "Cancelar" }));
  const dialog = within(screen.getByRole("alertdialog", { name: "Cancelar doação?" }));
  expect(dialog.getByText("Deseja cancelar sua doação para Terceira?")).toBeTruthy();
  await user.click(dialog.getByRole("button", { name: "Cancelar doação" }));

  const status = await intentCard(THREE).findByText(`Cancelada em ${dayText(now)}`);
  expect(screen.queryByRole("alert")).toBeNull();
  expect(buttonsIn(THREE)).toEqual([]);
  expect(intentCard(THREE).queryByText(CONTACT)).toBeNull();
  expect(intentCard(THREE).queryByRole("list", { name: STEPS })).toBeNull();
  const contacts = api.requests().filter(({ key }) => key.endsWith("/contact"));
  expect(contacts.map(({ key }) => key)).toEqual(
    [10, 11, 12].map((id) => `GET /api/intents/${String(id)}/contact`),
  );
  expect(document.activeElement).toBe(status);
});

it("reloads the donations when a notification is opened", async () => {
  const message = "Sua doação para a necessidade Cobertores mudou para Em contato.";
  const { user, api } = renderApp("/minhas-doacoes", asDonor(), {
    [UNREAD_COUNT]: count(1),
    [NOTIFICATIONS]: page(notification(1, { message, donation_intent_id: 10 })),
    "POST /api/notifications/1/read": { status: 204 },
    [MY_INTENTS]: [
      { status: 500, body: {} },
      { status: 200, body: [intent(10, "in_contact")] },
    ],
    "GET /api/intents/10/contact": WITH_PHONE,
  });

  expect((await screen.findByRole("alert")).textContent).toBe(SERVER_FAILURE);
  const panel = await openPanel(user, await bell());
  await user.click(await panel.findByRole("link", { name: new RegExp(`${message}$`) }));

  const step = await screen.findByRole("listitem", { current: "step" });
  expect(step.textContent).toBe("Em contato");
  expect(screen.queryByRole("alert")).toBeNull();
  const keys = api.requests().map(({ key }) => key);
  const order = keys.filter((key) => key === MY_INTENTS || key.startsWith("POST"));
  expect(order).toEqual([MY_INTENTS, "POST /api/notifications/1/read", MY_INTENTS]);
});

it("sends a manager back to the start", async () => {
  renderApp("/minhas-doacoes", asManager(), {
    "GET /api/institutions/me": { status: 200, body: [] },
  });

  expect(await screen.findByRole("heading", { name: "Olá, Ana Souza" })).toBeTruthy();
  expect(screen.queryByRole("heading", { name: "Minhas doações" })).toBeNull();
});
