import { screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { dayText, dayTimeText, daysAgo, tomorrowAt } from "../support/dates";
import {
  buttonsIn,
  contactOf,
  currentStep,
  intentCard,
  openReceived,
  stepsOf,
  WITH_PHONE,
} from "../support/donations";
import { intent } from "../support/fixtures";

const STEPS = "Andamento da doação";

it("shows the progress of each interest and the donor message", async () => {
  const plan = {
    created_at: daysAgo(3),
    contacted_at: daysAgo(2),
    scheduled_for: tomorrowAt(10).toISOString(),
  };
  const cancelled = { ...plan, cancelled_at: daysAgo(1), cancelled_by: "donor" };
  openReceived(
    {
      status: 200,
      body: [
        intent(1, "registered", { message: "Posso levar no sábado.\nTenho carro." }),
        intent(2, "delivery_scheduled", plan),
        intent(3, "cancelled", cancelled),
      ],
    },
    { [contactOf(1)]: WITH_PHONE, [contactOf(2)]: WITH_PHONE },
  );

  await screen.findByRole("listitem", { name: "Interesse 1" });
  expect(intentCard("Interesse 1").getByText("Mensagem do doador")).toBeTruthy();
  expect(intentCard("Interesse 1").getByText("Posso levar no sábado. Tenho carro.")).toBeTruthy();
  expect(intentCard("Interesse 2").queryByText("Mensagem do doador")).toBeNull();
  const scheduled = `Entrega agendada${dayTimeText(plan.scheduled_for)}`;
  expect(stepsOf("Interesse 2")).toEqual([
    `Registrada${dayText(plan.created_at)}`,
    `Em contato${dayText(plan.contacted_at)}`,
    scheduled,
    "Entregue",
    "Recebida",
  ]);
  expect(currentStep("Interesse 2")).toBe(scheduled);
  expect(screen.queryByText(/^Status|Entrega agendada para/)).toBeNull();
  const status = `Cancelada em ${dayText(cancelled.cancelled_at)}`;
  expect(intentCard("Interesse 3").getByText(status)).toBeTruthy();
  expect(intentCard("Interesse 3").queryByRole("list", { name: STEPS })).toBeNull();
  expect(buttonsIn("Interesse 3")).toEqual([]);
});
