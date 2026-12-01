import { useEffect, useState } from "react";
import { getInstitutionContact, getIntentContact, type PublicContact } from "../api/contacts";
import { friendlyMessage } from "../errors";
import { ErrorMessage } from "./ErrorMessage";
import { SECONDARY_CLASS } from "./Button";

type ContactTarget =
  | {
      type: "institution";
      institutionId: number;
      needId: number;
    }
  | {
      type: "intent";
      intentId: number;
    };

interface WhatsAppContactButtonProps {
  label: string;
  target: ContactTarget;
}

interface ContactResult {
  key: string;
  contact?: PublicContact;
  errorMessage?: string;
}

function contactKey(
  type: ContactTarget["type"],
  institutionId: number | undefined,
  needId: number | undefined,
  intentId: number | undefined,
): string {
  if (type === "institution") return `institution:${String(institutionId)}:${String(needId)}`;
  return `intent:${String(intentId)}`;
}

function loadContact(
  type: ContactTarget["type"],
  institutionId: number | undefined,
  needId: number | undefined,
  intentId: number | undefined,
): Promise<PublicContact> {
  if (type === "institution" && institutionId !== undefined && needId !== undefined) {
    return getInstitutionContact(institutionId, needId);
  }
  if (type === "intent" && intentId !== undefined) return getIntentContact(intentId);
  throw new Error("Contato inválido.");
}

function useContact(target: ContactTarget): ContactResult | null {
  const type = target.type;
  const institutionId = target.type === "institution" ? target.institutionId : undefined;
  const needId = target.type === "institution" ? target.needId : undefined;
  const intentId = target.type === "intent" ? target.intentId : undefined;
  const key = contactKey(type, institutionId, needId, intentId);
  const [result, setResult] = useState<ContactResult | null>(null);

  useEffect(() => {
    let active = true;
    Promise.resolve()
      .then(() => loadContact(type, institutionId, needId, intentId))
      .then((contact) => {
        if (active) setResult({ key, contact });
      })
      .catch((error: unknown) => {
        if (active) setResult({ key, errorMessage: friendlyMessage(error) });
      });

    return () => {
      active = false;
    };
  }, [type, institutionId, needId, intentId, key]);

  return result?.key === key ? result : null;
}

function ContactControl({ label, contact }: Readonly<{ label: string; contact: PublicContact }>) {
  const phone = contact.phone?.replace(/\D/g, "");
  if (!phone) {
    return (
      <div className="space-y-2">
        <button type="button" disabled className={SECONDARY_CLASS}>
          {label}
        </button>
        <span role="status" className="block text-sm text-slate-600">
          Não há telefone cadastrado para este contato.
        </span>
      </div>
    );
  }

  const href = `https://wa.me/${phone}?text=${encodeURIComponent(contact.message)}`;
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className={`${SECONDARY_CLASS} inline-flex items-center justify-center`}
    >
      {label}
    </a>
  );
}

export function WhatsAppContactButton({ label, target }: Readonly<WhatsAppContactButtonProps>) {
  const result = useContact(target);

  if (result?.errorMessage) return <ErrorMessage message={result.errorMessage} />;
  if (result?.contact) return <ContactControl label={label} contact={result.contact} />;

  return (
    <span role="status" className="block text-sm text-slate-600">
      Carregando contato…
    </span>
  );
}
