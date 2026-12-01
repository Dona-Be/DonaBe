import { get, post } from "./client";
import { listMyInstitutions } from "./institutions";

export type DonationIntentStatus =
  "registered" | "in_contact" | "delivery_scheduled" | "delivered" | "received" | "cancelled";

export interface IntentInstitution {
  id: number;
  legal_name: string;
  trade_name: string | null;
}

export interface DonationIntent {
  id: number;
  status: DonationIntentStatus;
  message: string | null;
  need_id: number;
  need_title: string;
  institution: IntentInstitution;
  donor_id: number;
  contacted_at: string | null;
  scheduled_for: string | null;
  delivered_at: string | null;
  received_at: string | null;
  cancelled_at: string | null;
  cancelled_by: string | null;
  created_at: string;
}

export function registerIntent(needId: number, message?: string): Promise<DonationIntent> {
  return post<DonationIntent>(
    `/needs/${String(needId)}/intents`,
    message ? { message } : undefined,
  );
}

export function listMyIntents(): Promise<DonationIntent[]> {
  return get<DonationIntent[]>("/intents/me");
}

function listInstitutionIntents(institutionId: number): Promise<DonationIntent[]> {
  return get<DonationIntent[]>(`/institutions/${String(institutionId)}/intents`);
}

export async function listReceivedIntents(): Promise<DonationIntent[]> {
  const institutions = await listMyInstitutions();
  const lists = await Promise.all(institutions.map(({ id }) => listInstitutionIntents(id)));
  return lists.flat();
}

export function contactIntent(intentId: number): Promise<DonationIntent> {
  return post<DonationIntent>(`/intents/${String(intentId)}/contact`);
}

export function scheduleIntent(intentId: number, scheduledFor: string): Promise<DonationIntent> {
  return post<DonationIntent>(`/intents/${String(intentId)}/schedule`, {
    scheduled_for: scheduledFor,
  });
}

export function deliverIntent(intentId: number): Promise<DonationIntent> {
  return post<DonationIntent>(`/intents/${String(intentId)}/deliver`);
}

export function receiveIntent(intentId: number): Promise<DonationIntent> {
  return post<DonationIntent>(`/intents/${String(intentId)}/receive`);
}

export function cancelIntent(intentId: number): Promise<DonationIntent> {
  return post<DonationIntent>(`/intents/${String(intentId)}/cancel`);
}
