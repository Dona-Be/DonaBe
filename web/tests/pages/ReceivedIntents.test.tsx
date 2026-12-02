import { fireEvent, screen, waitFor } from "@testing-library/react";
import { expect, it } from "vitest";
import { dayTimeText, inputValue, tomorrowAt, yesterdayAt } from "../support/dates";
import {
  buttonsIn,
  contactOf,
  currentStep,
  intentCard,
  NO_PHONE,
  openReceived,
  shownCards,
  WITH_PHONE,
} from "../support/donations";
import { intent } from "../support/fixtures";

const SCHEDULE = "POST /api/intents/1/schedule";
const CONTACT = "Contatar doador";
const TITLE = "Interesses recebidos";

it("shows each interest with only the actions of its status", async () => {
  const scheduled = { scheduled_for: tomorrowAt(10).toISOString() };
  const { user, api } = openReceived(
    {
      status: 200,
      body: [
        intent(1, "registered"),
        intent(2, "in_contact"),
        intent(3, "delivery_scheduled", scheduled),
        intent(4, "delivered"),
        intent(5, "received"),
        intent(6, "cancelled", scheduled),
      ],
    },
    Object.fromEntries([1, 2, 3, 4, 5].map((id) => [contactOf(id), WITH_PHONE])),
  );

  expect(await screen.findByRole("heading", { name: TITLE })).toBeTruthy();
  expect(screen.getAllByRole("heading", { name: "Cobertores" })).toHaveLength(6);
  await waitFor(() => expect(screen.getAllByRole("link", { name: CONTACT })).toHaveLength(5));
  const buttons = [1, 2, 3, 4, 5, 6].map((id) => buttonsIn(`Interesse ${String(id)}`));
  expect(buttons).toEqual([
    ["Em contato", "Cancelar"],
    ["Agendar entrega", "Cancelar"],
    ["Cancelar"],
    ["Confirmar recebimento"],
    [],
    [],
  ]);
  const contacts = api.requests().filter(({ key }) => key.endsWith("/contact"));
  expect(contacts.map(({ key }) => key)).toEqual([1, 2, 3, 4, 5].map(contactOf));
  await user.click(screen.getByRole("button", { name: "Entregue 1" }));
  expect(shownCards()).toEqual(["Interesse 4"]);
  await user.click(screen.getByRole("button", { name: "Todos 6" }));
  expect(shownCards()).toHaveLength(6);
});

it("takes an interest from contact to receipt", async () => {
  const tomorrow = tomorrowAt(10);
  const { user, api } = openReceived(
    { status: 200, body: [intent(1, "registered"), intent(2, "delivered")] },
    {
      [contactOf(1)]: NO_PHONE,
      [contactOf(2)]: WITH_PHONE,
      "POST /api/intents/1/contact": { status: 200, body: intent(1, "in_contact") },
      [SCHEDULE]: {
        status: 200,
        body: intent(1, "delivery_scheduled", { scheduled_for: tomorrow.toISOString() }),
      },
      "POST /api/intents/2/receive": { status: 200, body: intent(2, "received") },
    },
  );
  const date = () => screen.getByLabelText("Data da entrega");
  const schedule = () =>
    user.click(intentCard("Interesse 1").getByRole("button", { name: "Agendar entrega" }));

  await screen.findByRole("listitem", { name: "Interesse 1" });
  await user.click(intentCard("Interesse 1").getByRole("button", { name: "Em contato" }));
  await intentCard("Interesse 1").findByRole("button", { name: "Agendar entrega" });
  expect(currentStep("Interesse 1")).toBe("Em contato");
  await schedule();
  expect(intentCard("Interesse 1").queryByText(CONTACT)).toBeNull();
  fireEvent.change(date(), { target: { value: inputValue(yesterdayAt(10)) } });
  await schedule();
  expect(api.sent("POST /api/intents/1/contact")).toHaveLength(1);
  expect(api.sent(SCHEDULE)).toEqual([]);
  await user.click(intentCard("Interesse 1").getByRole("button", { name: "Voltar" }));
  expect(
    await intentCard("Interesse 1").findByText("O doador não cadastrou telefone."),
  ).toBeTruthy();
  expect(buttonsIn("Interesse 1")).toEqual([CONTACT, "Agendar entrega", "Cancelar"]);
  await schedule();
  fireEvent.change(date(), { target: { value: inputValue(tomorrow) } });
  await schedule();

  expect(await intentCard("Interesse 1").findByText(dayTimeText(tomorrow))).toBeTruthy();
  expect(currentStep("Interesse 1")).toBe(`Entrega agendada${dayTimeText(tomorrow)}`);
  expect(api.sent(SCHEDULE)).toEqual([{ scheduled_for: tomorrow.toISOString() }]);
  // this donor has no phone, so the disabled contact button stays
  expect(buttonsIn("Interesse 1")).toEqual([CONTACT, "Cancelar"]);
  await user.click(
    intentCard("Interesse 2").getByRole("button", { name: "Confirmar recebimento" }),
  );
  await waitFor(() => expect(currentStep("Interesse 2")).toBe("Recebida"));
});
