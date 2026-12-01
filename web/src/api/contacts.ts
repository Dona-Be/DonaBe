import { get } from "./client";

export interface PublicContact {
  recipient_name: string;
  phone: string | null;
  message: string;
}

export function getInstitutionContact(
  institutionId: number,
  needId: number,
): Promise<PublicContact> {
  return get<PublicContact>(
    `/institutions/${String(institutionId)}/contact?need_id=${String(needId)}`,
  );
}

export function getIntentContact(intentId: number): Promise<PublicContact> {
  return get<PublicContact>(`/intents/${String(intentId)}/contact`);
}
