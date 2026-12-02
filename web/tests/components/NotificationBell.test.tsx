import { screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import type { Notification } from "../../src/api/notifications";
import { bell, count, NOTIFICATIONS, openPanel, page, UNREAD_COUNT } from "../support/bell";
import { daysAgo, minutesAgo } from "../support/dates";
import { held } from "../support/fakeApi";
import { notification } from "../support/fixtures";
import { asDonor, asManager } from "../support/people";
import { renderApp } from "../support/render";

const READ_ALL = "POST /api/notifications/read-all";
const SERVER_FAILURE = "O servidor não conseguiu concluir a operação. Tente novamente.";

it.each([
  {
    label: "donor",
    session: asDonor(),
    unread: 9,
    badge: "9",
    message: "Sua doação para a necessidade Ração mudou para Em contato.",
    href: "/minhas-doacoes?intencao=101",
  },
  {
    label: "manager",
    session: asManager(),
    unread: 10,
    badge: "9+",
    message: "Maria Silva quer doar para a necessidade Cobertores.",
    href: "/interesses-recebidos?intencao=101",
  },
])("the bell shows the unread count and links to the role's intents ($label)", async (row) => {
  const { user } = renderApp("/perfil", row.session, {
    [UNREAD_COUNT]: count(row.unread),
    [NOTIFICATIONS]: page(notification(1, { message: row.message })),
  });

  const name = `Notificações, ${String(row.unread)} não lidas`;
  const icon = await screen.findByRole("button", { name });
  expect(icon.textContent).toBe(`Notificações${row.badge}`);

  const link = await (await openPanel(user, icon)).findByRole("link");
  expect(link.getAttribute("href")).toBe(row.href);
});

it("a donor reads the notifications", async () => {
  const message = "Sua doação para a necessidade Ração mudou para Em contato.";
  const first = notification(1, { message });
  const third = notification(3);
  const second = notification(2, { read_at: minutesAgo(1), created_at: daysAgo(3) });
  const read = (item: Notification) => ({ ...item, read_at: minutesAgo(1) });
  const { user, api } = renderApp("/", asDonor(), {
    [UNREAD_COUNT]: [0, 0, 2, 1, 0, 0].map(count),
    [NOTIFICATIONS]: [page(), page(first, third, second), page(read(first), read(third), second)],
    "POST /api/notifications/3/read": { status: 204 },
    "POST /api/notifications/1/read": { status: 204 },
    "GET /api/intents/me": { status: 200, body: [] },
  });
  const icon = await bell();

  const empty = await openPanel(user, icon);
  expect(await empty.findByText("Você não tem notificações.")).toBeTruthy();
  const markAll = empty.getByRole("button", { name: "Marcar todas como lidas" });
  expect(markAll.hasAttribute("disabled")).toBe(true);
  await user.keyboard("{Escape}");
  expect(screen.queryByRole("region", { name: "Notificações" })).toBeNull();
  expect(document.activeElement).toBe(icon);
  const items = await (await openPanel(user, icon)).findAllByRole("listitem");
  expect(await screen.findByRole("button", { name: "Notificações, 2 não lidas" })).toBe(icon);
  expect(items[0]?.textContent).toContain(`Não lida: ${message}`);
  expect(items[0]?.textContent).toContain("há 5 minutos");
  expect(items[2]?.textContent).toContain("há 3 dias");
  expect(items[2]?.textContent).not.toContain("Não lida");
  expect(within(items[2]).queryByRole("button")).toBeNull();
  await user.click(within(items[1]).getByRole("button", { name: "Marcar como lida" }));
  expect(await screen.findByRole("button", { name: "Notificações, 1 não lida" })).toBe(icon);
  await user.click(within(items[0]).getByRole("link"));

  expect(await screen.findByRole("heading", { name: "Minhas doações" })).toBeTruthy();
  expect(screen.queryByRole("region", { name: "Notificações" })).toBeNull();
  const last = await openPanel(user, icon);
  await user.click(await last.findByRole("link", { name: "Notificação 2" }));
  const posts = api.requests().filter(({ key }) => key.startsWith("POST"));
  expect(posts.map(({ key }) => key)).toEqual([
    "POST /api/notifications/3/read",
    "POST /api/notifications/1/read",
  ]);
});

it("loads the next page without repeating a notification", async () => {
  const firstPage = Array.from({ length: 20 }, (_, index) => notification(index + 1));
  const { user, api } = renderApp("/perfil", asDonor(), {
    [UNREAD_COUNT]: count(21),
    [NOTIFICATIONS]: [page(...firstPage), page(notification(20), notification(21))],
  });

  const open = await openPanel(user, await bell());
  await user.click(await open.findByRole("button", { name: "Carregar mais" }));

  expect(await open.findByText("Notificação 21")).toBeTruthy();
  expect(open.getAllByRole("listitem")).toHaveLength(21);
  expect(open.queryByRole("button", { name: "Carregar mais" })).toBeNull();
  const asked = api.requests().filter(({ key }) => key === NOTIFICATIONS);
  expect(asked.map(({ query }) => query.get("page"))).toEqual(["1", "2"]);
});

it("ignores a count answered before marking everything as read", async () => {
  const oldCount = held();
  const { user, api } = renderApp("/perfil", asDonor(), {
    [UNREAD_COUNT]: [count(2), oldCount, count(0)],
    [NOTIFICATIONS]: page(notification(1), notification(3)),
    [READ_ALL]: { status: 204 },
  });

  const open = await openPanel(user, await screen.findByRole("button", { name: /2 não lidas/ }));
  await open.findAllByRole("listitem");
  const markAll = open.getByRole("button", { name: "Marcar todas como lidas" });
  await user.click(markAll);

  expect(await screen.findByRole("button", { name: "Notificações" })).toBeTruthy();
  expect(api.sent(READ_ALL)).toEqual([undefined]);
  expect(open.queryByText(/Não lida/)).toBeNull();
  expect(markAll.hasAttribute("disabled")).toBe(true);
  await oldCount.release({ status: 200, body: { count: 2 } });
  expect(screen.getByRole("button", { name: "Notificações" })).toBeTruthy();
});

it("failures keep the bell working", async () => {
  const { user } = renderApp("/", asDonor(), {
    [UNREAD_COUNT]: { status: 500 },
    [NOTIFICATIONS]: [page(notification(1)), { status: 500 }],
    [READ_ALL]: { status: 500 },
    "GET /api/intents/me": { status: 200, body: [] },
  });
  const icon = await bell();

  const open = await openPanel(user, icon);
  await open.findAllByRole("listitem");
  const markAll = open.getByRole("button", { name: "Marcar todas como lidas" });
  expect(markAll.hasAttribute("disabled")).toBe(false);
  expect(screen.queryByRole("alert")).toBeNull();
  await user.click(markAll);
  expect((await open.findByRole("alert")).textContent).toBe(SERVER_FAILURE);
  expect(icon.getAttribute("aria-label")).toBe("Notificações");
  await user.click(await screen.findByRole("heading", { name: "Olá, Maria Silva" }));
  expect(screen.queryByRole("region", { name: "Notificações" })).toBeNull();

  const reopened = await openPanel(user, icon);
  expect((await reopened.findByRole("alert")).textContent).toBe(SERVER_FAILURE);
});
