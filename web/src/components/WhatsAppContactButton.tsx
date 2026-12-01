import { useEffect, useEffectEvent, useState } from "react";
import type { PublicContact } from "../api/contacts";
import { friendlyMessage } from "../errors";
import { ErrorMessage } from "./ErrorMessage";
import { SECONDARY_CLASS } from "./Button";

interface WhatsAppContactButtonProps {
  label: string;
  load: () => Promise<PublicContact>;
}

export function WhatsAppContactButton({ label, load }: Readonly<WhatsAppContactButtonProps>) {
  const [contact, setContact] = useState<PublicContact | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  // Cards key this button by id, so a new load is the same contact
  const loadContact = useEffectEvent(load);

  useEffect(() => {
    let active = true;
    loadContact()
      .then((loaded) => {
        if (active) setContact(loaded);
      })
      .catch((error: unknown) => {
        if (active) setErrorMessage(friendlyMessage(error));
      });
    return () => {
      active = false;
    };
  }, []);

  if (errorMessage) return <ErrorMessage message={errorMessage} />;
  if (!contact) {
    return (
      <span role="status" className="block text-sm text-slate-600">
        Carregando contato…
      </span>
    );
  }
  if (!contact.phone) {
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

  const href = `https://wa.me/${contact.phone}?text=${encodeURIComponent(contact.message)}`;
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
