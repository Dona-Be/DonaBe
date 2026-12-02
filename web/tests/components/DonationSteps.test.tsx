import { render, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import type { DonationIntentStatus } from "../../src/api/intents";
import { DonationSteps } from "../../src/components/DonationSteps";
import { dayText, daysAgo } from "../support/dates";
import { intent } from "../support/fixtures";

const STEPS: [DonationIntentStatus, string][] = [
  ["registered", "Registrada"],
  ["in_contact", "Em contato"],
  ["delivery_scheduled", "Entrega agendada"],
  ["delivered", "Entregue"],
  ["received", "Recebida"],
];

// a reached step shows a check mark even when an older record has no date
function reachedSteps(): boolean[] {
  const list = screen.getByRole("list", { name: "Andamento da doação" });
  return within(list)
    .getAllByRole("listitem")
    .map((step) => step.querySelector("svg") !== null);
}

it.each(STEPS.map(([status, label], index) => ({ status, label, index })))(
  "marks $label as the current step after the reached ones",
  ({ status, label, index }) => {
    render(<DonationSteps intent={intent(1, status)} statusId="status-1" />);

    const current = screen.getByRole("listitem", { current: "step" });
    expect(within(current).getByText(label)).toBeTruthy();
    expect(reachedSteps()).toEqual(STEPS.map((_, step) => step <= index));
  },
);

it("shows only the cancellation, with its date when there is one", () => {
  const cancelledAt = daysAgo(1);
  const cancelled = (changes = {}) => intent(1, "cancelled", { cancelled_by: "donor", ...changes });
  const { rerender } = render(
    <DonationSteps intent={cancelled({ cancelled_at: cancelledAt })} statusId="status-1" />,
  );

  expect(screen.queryByRole("list")).toBeNull();
  const status = screen.getByText(`Cancelada em ${dayText(cancelledAt)}`);
  expect(status.id).toBe("status-1");
  rerender(<DonationSteps intent={cancelled()} statusId="status-1" />);
  expect(screen.getByText("Cancelada").id).toBe("status-1");
});
