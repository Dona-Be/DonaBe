import type { DonationIntent, DonationIntentStatus } from "../api/intents";

export const intentStatusLabels: Record<DonationIntentStatus, string> = {
  registered: "Registrada",
  in_contact: "Em contato",
  delivery_scheduled: "Entrega agendada",
  delivered: "Entregue",
  received: "Recebida",
  cancelled: "Cancelada",
};

export const activeStatuses: DonationIntentStatus[] = [
  "registered",
  "in_contact",
  "delivery_scheduled",
];

export function institutionName(intent: DonationIntent): string {
  return intent.institution.trade_name ?? intent.institution.legal_name;
}
