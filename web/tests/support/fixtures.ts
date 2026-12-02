import type { PublicContact } from "../../src/api/contacts";
import type { DonationIntent, DonationIntentStatus } from "../../src/api/intents";
import type { Need } from "../../src/api/needs";
import type { Notification } from "../../src/api/notifications";
import type { SearchResult } from "../../src/api/search";
import { minutesAgo } from "./dates";

export function intent(
  id: number,
  status: DonationIntentStatus,
  changes: Partial<DonationIntent> = {},
): DonationIntent {
  return {
    id,
    status,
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
    created_at: minutesAgo(5),
    ...changes,
  };
}

export function need(id: number, title: string, changes: Partial<Need> = {}): Need {
  return {
    id,
    title,
    description: "Cobertores de casal para o inverno.",
    quantity: "20 unidades",
    status: "open",
    closed_at: null,
    ...changes,
  };
}

export function notification(id: number, changes: Partial<Notification> = {}): Notification {
  return {
    id,
    type: "intent_status_changed",
    message: `Notificação ${String(id)}`,
    donation_intent_id: 100 + id,
    read_at: null,
    created_at: minutesAgo(5),
    ...changes,
  };
}

export function result(
  id: number,
  name: string,
  changes: Partial<SearchResult> = {},
): SearchResult {
  return {
    id,
    type: "association",
    legal_name: "ASSOCIACAO AMIGOS DOS ANIMAIS",
    trade_name: name,
    causes: ["animals", "environment"],
    verdict: "nonprofit",
    distance_km: 0.487,
    score: null,
    match_reasons: [],
    open_needs_count: 3,
    ...changes,
  };
}

export function contact(phone: string | null): PublicContact {
  return {
    recipient_name: "Aacd Ibirapuera",
    phone,
    message:
      "Olá, Aacd Ibirapuera! Sou Maria Silva e vi no DonaBe a necessidade Cobertores. Como posso ajudar?",
  };
}
