import { screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { dayText, minutesAgo } from "../support/dates";
import {
  buttonsIn,
  CONFLICT,
  contactOf,
  intentCard,
  openReceived,
  WITH_PHONE,
} from "../support/donations";
import { intent } from "../support/fixtures";

const CONTACT = "Contatar doador";
const CONFIRM = "Cancelar interesse";
const TITLE = "Interesses recebidos";

it("cancels after confirming and clears an earlier refusal", async () => {
  const registered = [1, 2, 3].map((id) => intent(id, "registered"));
  const today = `Cancelada em ${dayText(minutesAgo(0))}`;
  const cancelled = (id: number) =>
    intent(id, "cancelled", { cancelled_at: minutesAgo(0), cancelled_by: "donor" });
  const { user } = openReceived(
    [
      { status: 200, body: registered },
      { status: 200, body: [cancelled(1), ...registered.slice(1)] },
    ],
    {
      ...Object.fromEntries([1, 2, 3].map((id) => [contactOf(id), WITH_PHONE])),
      "POST /api/intents/1/contact": CONFLICT,
      "POST /api/intents/2/cancel": { status: 200, body: cancelled(2) },
      "POST /api/intents/3/cancel": { status: 200, body: cancelled(3) },
    },
  );

  await screen.findByRole("listitem", { name: "Interesse 1" });
  await user.click(intentCard("Interesse 1").getByRole("button", { name: "Em contato" }));
  expect(await intentCard("Interesse 1").findByText(today)).toBeTruthy();
  expect(buttonsIn("Interesse 1")).toEqual([]);
  expect(intentCard("Interesse 1").queryByText(CONTACT)).toBeNull();
  expect(screen.getByRole("alert").textContent).toBe(CONFLICT.body.detail);
  await user.click(intentCard("Interesse 2").getByRole("button", { name: "Cancelar" }));
  const dialog = within(screen.getByRole("alertdialog", { name: "Cancelar interesse?" }));
  expect(dialog.getByText("Deseja cancelar o interesse em Cobertores?")).toBeTruthy();
  expect(dialog.queryByRole("alert")).toBeNull();
  await user.click(dialog.getByRole("button", { name: CONFIRM }));

  const status = await intentCard("Interesse 2").findByText(today);
  expect(screen.queryByRole("alertdialog")).toBeNull();
  expect(screen.queryByRole("alert")).toBeNull();
  expect(intentCard("Interesse 2").queryByText(CONTACT)).toBeNull();
  expect(document.activeElement).toBe(status);
  // the cancelled card leaves the filtered list, so the title takes the focus
  await user.click(screen.getByRole("button", { name: "Registrada 1" }));
  await user.click(intentCard("Interesse 3").getByRole("button", { name: "Cancelar" }));
  await user.click(screen.getByRole("button", { name: CONFIRM }));
  expect(await screen.findByText("Nenhum interesse recebido neste status.")).toBeTruthy();
  expect(document.activeElement).toBe(screen.getByRole("heading", { name: TITLE }));
});
