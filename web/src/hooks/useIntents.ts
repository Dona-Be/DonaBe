import { useEffect, useState } from "react";
import { useLocation } from "react-router";
import type { DonationIntent } from "../api/intents";
import { friendlyMessage } from "../errors";

export function useIntents(load: () => Promise<DonationIntent[]>) {
  const [intents, setIntents] = useState<DonationIntent[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloads, setReloads] = useState(0);
  // A new visit, such as a notification link, reloads the latest statuses.
  const { key } = useLocation();

  useEffect(() => {
    let active = true;
    load()
      .then((items) => {
        if (!active) return;
        setIntents(items);
        setLoadError(null);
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
  }, [load, key, reloads]);

  function replace(updated: DonationIntent) {
    setIntents((current) => current.map((intent) => (intent.id === updated.id ? updated : intent)));
  }

  function reload() {
    setReloads((count) => count + 1);
  }

  return { intents, loading, loadError, replace, reload };
}
