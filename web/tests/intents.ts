import { screen, within } from "@testing-library/react";
import type { DonationIntent } from "../src/api/intents";

export const INTENT: DonationIntent = {
  id: 10,
  status: "registered",
  message: null,
  need_id: 1,
  need_title: "Cobertores",
  institution: { id: 1, legal_name: "Instituição Legal", trade_name: "Instituição" },
  donor_id: 2,
  contacted_at: null,
  scheduled_for: null,
  delivered_at: null,
  received_at: null,
  cancelled_at: null,
  cancelled_by: null,
  created_at: new Date(2026, 10, 25, 12).toISOString(),
};

export const INSTITUTION_PAGE = "GET /api/institutions/1";
export const OPEN_NEED = {
  id: 1,
  title: "Cobertores",
  description: "Cobertores de casal para o inverno.",
  quantity: "20",
};

export const CONTACT = {
  recipient_name: "Instituição",
  phone: "551120000000",
  message: "Olá! Quero falar sobre Cobertores.",
};

export const CONFLICT = {
  status: 409,
  body: { detail: "Não é possível fazer essa mudança de status na intenção de doação." },
};

export function buttonsIn(card: string): string[] {
  const buttons = within(screen.getByRole("listitem", { name: card })).queryAllByRole("button");
  return buttons.map((button) => button.textContent);
}
