import { screen, within } from "@testing-library/react";
import type { InstitutionWithNeeds, OpenNeed } from "../../src/api/institutions";
import type { Answer, Reply, Routes, Sent } from "./fakeApi";
import { contact } from "./fixtures";
import { asManager, INSTITUTION } from "./people";
import { renderApp } from "./render";

export const PAGE = "GET /api/institutions/1";
export const CONTACTS = "GET /api/institutions/1/contact";
export const MY_INTENTS = "GET /api/intents/me";
export const RECEIVED = "GET /api/institutions/1/intents";
export const contactOf = (id: number) => `GET /api/intents/${String(id)}/contact`;

export const CONFLICT = {
  status: 409,
  body: { detail: "Não é possível fazer essa mudança de status na intenção de doação." },
};
export const WITH_PHONE: Answer = { status: 200, body: contact("551120000000") };
export const NO_PHONE: Answer = { status: 200, body: contact(null) };

export function openNeed(id: number, title: string, quantity: string | null = null): OpenNeed {
  return { id, title, description: `${title}, doação de quem puder.`, quantity };
}

// an institution without trade name, causes or contacts
export const BARE: Partial<InstitutionWithNeeds> = {
  trade_name: null,
  causes: [],
  phone: null,
  contact_email: null,
  website: null,
  instagram: null,
  facebook: null,
  twitter: null,
};

export function publicPage(needs: OpenNeed[], changes: Partial<InstitutionWithNeeds> = {}) {
  return { status: 200, body: { ...INSTITUTION, open_needs: needs, ...changes } };
}

// need 1 has a phone, need 2 has none and the others are not found
export function contactOfNeed({ query }: Sent): Answer {
  if (query.get("need_id") === "1") return WITH_PHONE;
  if (query.get("need_id") === "2") return NO_PHONE;
  return { status: 404, body: { detail: "Necessidade não encontrada." } };
}

export function inNeed(title: string) {
  const item = screen.getByRole("heading", { name: title }).closest("li");
  if (!item) throw new Error(`need ${title} is outside a list item`);
  return within(item);
}

export function intentCard(name: string) {
  return within(screen.getByRole("listitem", { name }));
}

export function shownCards() {
  return screen
    .queryAllByRole("listitem", { name: /^Interesse \d$/ })
    .map((card) => card.getAttribute("aria-label"));
}

export function stepsOf(name: string): string[] {
  const steps = intentCard(name).getByRole("list", { name: "Andamento da doação" });
  return within(steps)
    .getAllByRole("listitem")
    .map(({ textContent }) => textContent);
}

export function currentStep(name: string): string {
  return intentCard(name).getByRole("listitem", { current: "step" }).textContent;
}

export function buttonsIn(name: string): string[] {
  return intentCard(name)
    .queryAllByRole("button")
    .map(({ textContent }) => textContent);
}

export function openReceived(intents: Reply, routes: Routes = {}) {
  return renderApp("/interesses-recebidos", asManager(), {
    "GET /api/institutions/me": { status: 200, body: [INSTITUTION] },
    [RECEIVED]: intents,
    ...routes,
  });
}
