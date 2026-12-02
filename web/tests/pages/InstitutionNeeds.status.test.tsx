import { screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { dayText, minutesAgo } from "../support/dates";
import { held } from "../support/fakeApi";
import { need } from "../support/fixtures";
import { card, dialog, filter, openNeeds, outside } from "../support/needs";

const FULFILL = "POST /api/needs/7/fulfill";
const BLANKETS = need(7, "Cobertores");

it("asks before marking a need as fulfilled", async () => {
  const closedAt = minutesAgo(0);
  const fulfilled = need(7, "Cobertores", { status: "fulfilled", closed_at: closedAt });
  const { user, api } = openNeeds([BLANKETS], { [FULFILL]: { status: 200, body: fulfilled } });
  const opener = await screen.findByRole("button", { name: "Marcar como atendida" });

  await user.click(opener);
  const asked = dialog("Marcar como atendida?");
  const back = asked.getByRole("button", { name: "Voltar" });
  expect(asked.getByText("“Cobertores” deixa de aparecer para os doadores.")).toBeTruthy();
  expect(document.activeElement).toBe(back);
  await user.tab({ shift: true });
  expect(document.activeElement).toBe(asked.getByRole("button", { name: "Marcar como atendida" }));
  await user.tab();
  expect(document.activeElement).toBe(back);
  await user.click(outside());
  expect(screen.getByRole("alertdialog")).toBeTruthy();
  await user.click(back);
  expect(screen.queryByRole("alertdialog")).toBeNull();
  expect(document.activeElement).toBe(opener);
  expect(api.sent(FULFILL)).toEqual([]);
  await user.click(opener);
  await user.click(dialog().getByRole("button", { name: "Marcar como atendida" }));
  const notice = await screen.findByRole("status");
  expect(notice.textContent).toBe("“Cobertores” foi marcada como atendida.");
  expect(document.activeElement).toBe(notice);
  expect(api.sent(FULFILL)).toHaveLength(1);
  expect(filter(/^Abertas/).textContent).toBe("Abertas 0");
  await user.click(filter(/^Atendidas/));
  expect(card("Cobertores").getByText(`Atendida em ${dayText(closedAt)}`)).toBeTruthy();
});

it("locks the dialog and shows why closing failed", async () => {
  const detail = "Apenas necessidades abertas podem mudar de status.";
  const close = held();
  const { user } = openNeeds([BLANKETS], { "POST /api/needs/7/close": close });

  await user.click(await screen.findByRole("button", { name: "Encerrar" }));
  const asked = dialog("Encerrar necessidade?");
  await user.click(asked.getByRole("button", { name: "Encerrar" }));
  await user.keyboard("{Escape}");
  expect(screen.getByRole("alertdialog")).toBeTruthy();
  expect(asked.getByRole("button", { name: "Voltar" }).hasAttribute("disabled")).toBe(true);
  expect(asked.getByRole("button", { name: "Encerrar" }).hasAttribute("disabled")).toBe(true);
  await close.release({ status: 409, body: { detail } });
  expect((await asked.findByRole("alert")).textContent).toBe(detail);
  await user.keyboard("{Escape}");
  expect(screen.queryByRole("alertdialog")).toBeNull();
  expect(filter(/^Abertas/).textContent).toBe("Abertas 1");
});
