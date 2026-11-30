import { useEffect, useState } from "react";
import type { DonationIntent } from "../api/intents";
import { friendlyMessage } from "../errors";

export function useIntents(load: () => Promise<DonationIntent[]>) {
  const [intents, setIntents] = useState<DonationIntent[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    load()
      .then((items) => {
        if (active) setIntents(items);
      })
      .catch((error: unknown) => {
        if (active) setLoadError(friendlyMessage(error));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [load]);

  function replace(updated: DonationIntent) {
    setIntents((current) => current.map((intent) => (intent.id === updated.id ? updated : intent)));
  }

  return { intents, loading, loadError, replace };
}
