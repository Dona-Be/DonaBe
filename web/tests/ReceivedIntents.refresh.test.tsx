import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { DonationIntent } from "../src/api/intents";
import { INSTITUTION, MANAGER_SESSION, mockFetch, renderApp } from "./helpers";
import { cancelled, CONFLICT, CONTACT, INTENT } from "./intents";

type Responses = Parameters<typeof mockFetch>[0];

const RECEIVED = "GET /api/institutions/1/intents";
const REGISTERED: DonationIntent = { ...INTENT, id: 1 };

function openPage() {
  const responses: Responses = {
    ...MANAGER_SESSION,
    "GET /api/institutions/me": { body: [INSTITUTION] },
    [RECEIVED]: { body: [REGISTERED] },
    "GET /api/intents/1/contact": { body: CONTACT },
  };
  mockFetch(responses);
  return { responses, user: renderApp("/interesses-recebidos") };
}

describe("ReceivedIntents refresh", () => {
  it("reloads the interests after a refused contact", async () => {
    const { responses, user } = openPage();
    const card = await screen.findByRole("listitem", { name: "Interesse 1" });
    mockFetch({
      ...responses,
      [RECEIVED]: { body: [cancelled(REGISTERED, "donor")] },
      "POST /api/intents/1/contact": CONFLICT,
    });

    await user.click(within(card).getByRole("button", { name: "Em contato" }));

    expect(await screen.findByText("Status: Cancelada")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Em contato" })).toBeNull();
    expect(screen.getAllByRole("alert").map((alert) => alert.textContent)).toEqual([
      CONFLICT.body.detail,
    ]);
  });

  it("moves the focus to the status of the cancelled interest", async () => {
    const { responses, user } = openPage();
    responses["POST /api/intents/1/cancel"] = { body: cancelled(REGISTERED, "manager") };

    const card = await screen.findByRole("listitem", { name: "Interesse 1" });
    await user.click(within(card).getByRole("button", { name: "Cancelar" }));
    await user.click(screen.getByRole("button", { name: "Cancelar interesse" }));

    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(document.activeElement?.textContent).toBe("Status: Cancelada");
  });
});
