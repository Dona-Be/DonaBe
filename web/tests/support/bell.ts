import { screen, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import type { Notification } from "../../src/api/notifications";

export const UNREAD_COUNT = "GET /api/notifications/unread-count";
export const NOTIFICATIONS = "GET /api/notifications";

export function count(value: number) {
  return { status: 200, body: { count: value } };
}

export function page(...items: Notification[]) {
  return { status: 200, body: items };
}

export function bell() {
  return screen.findByRole("button", { name: /^Notificações/ });
}

export async function openPanel(user: UserEvent, icon: HTMLElement) {
  await user.click(icon);
  return within(await screen.findByRole("region", { name: "Notificações" }));
}
