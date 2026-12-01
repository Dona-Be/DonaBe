import { useEffect, useEffectEvent, useId, useState } from "react";
import type { PublicContact } from "../api/contacts";
import { friendlyMessage } from "../errors";
import { SECONDARY_CLASS } from "./Button";

interface WhatsAppContactButtonProps {
  label: string;
  noPhoneHint: string;
  load: () => Promise<PublicContact>;
}

export function WhatsAppContactButton({
  label,
  noPhoneHint,
  load,
}: Readonly<WhatsAppContactButtonProps>) {
  const [contact, setContact] = useState<PublicContact | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const hintId = useId();
  // Each card is keyed by its id, so a new load fetches the same contact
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

  if (contact?.phone) {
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

  const hint = errorMessage ?? (contact && noPhoneHint);
  return (
    <div className="flex flex-col items-start gap-1">
      <button
        type="button"
        disabled
        aria-describedby={hint ? hintId : undefined}
        className={SECONDARY_CLASS}
      >
        {label}
      </button>
      {hint && (
        <p id={hintId} className="w-0 min-w-full text-sm text-slate-600">
          {hint}
        </p>
      )}
    </div>
  );
}
