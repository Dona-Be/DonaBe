import { useEffect, useState } from "react";

function statusId(intentId: number): string {
  return `intent-status-${String(intentId)}`;
}

export function useStatusFocus(fallbackId?: string) {
  // A new object per request, so the same intent can take the focus again
  const [target, setTarget] = useState<{ intentId: number } | null>(null);

  useEffect(() => {
    if (!target) return;
    // The fallback takes the focus when the intent left the list
    const status = document.getElementById(statusId(target.intentId));
    const fallback = fallbackId ? document.getElementById(fallbackId) : null;
    (status ?? fallback)?.focus();
  }, [target, fallbackId]);

  function focusStatus(intentId: number) {
    setTarget({ intentId });
  }

  return { statusId, focusStatus };
}
