import { useEffect, useState } from "react";
import {
  cancelIntent,
  deliverIntent,
  listMyIntents,
  type DonationIntent,
  type DonationIntentStatus,
} from "../api/intents";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { ErrorMessage } from "../components/ErrorMessage";
import { friendlyMessage } from "../errors";
import { formatDate } from "../format";
import { useAction } from "../hooks/useAction";

const statusLabels: Record<DonationIntentStatus, string> = {
  registered: "Registrada",
  in_contact: "Em contato",
  delivery_scheduled: "Entrega agendada",
  delivered: "Entregue",
  received: "Recebida",
  cancelled: "Cancelada",
};

const timelineStatuses: DonationIntentStatus[] = [
  "registered",
  "in_contact",
  "delivery_scheduled",
  "delivered",
  "received",
];

function institutionName(intent: DonationIntent): string {
  return intent.institution.trade_name ?? intent.institution.legal_name;
}

function Timeline({ intent }: Readonly<{ intent: DonationIntent }>) {
  if (intent.status === "cancelled") {
    return (
      <p className="text-sm font-semibold text-slate-600">
        Cancelada em {intent.cancelled_at ? formatDate(intent.cancelled_at) : "data desconhecida"}
      </p>
    );
  }

  const reached = timelineStatuses.indexOf(intent.status);
  return (
    <ol aria-label="Linha do tempo" className="flex flex-wrap gap-2">
      {timelineStatuses.map((status, index) => (
        <li
          key={status}
          className={
            index <= reached
              ? "rounded-full bg-sky-100 px-3 py-1 text-sm font-bold text-sky-950"
              : "rounded-full border border-slate-300 px-3 py-1 text-sm text-slate-500"
          }
        >
          {statusLabels[status]}
        </li>
      ))}
    </ol>
  );
}

export function MyDonations() {
  const [intents, setIntents] = useState<DonationIntent[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<DonationIntent | null>(null);
  const action = useAction();

  useEffect(() => {
    let active = true;
    listMyIntents()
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
  }, []);

  function replace(updated: DonationIntent) {
    setIntents((current) => current.map((intent) => (intent.id === updated.id ? updated : intent)));
  }

  if (loading) return <output className="block">Carregando doações…</output>;
  if (loadError) return <ErrorMessage message={loadError} />;

  return (
    <section className="space-y-5 rounded border border-slate-200 bg-white p-6 sm:p-8">
      <h1 className="text-3xl font-extrabold">Minhas doações</h1>
      {intents.length === 0 ? (
        <p className="text-slate-600">Você ainda não registrou nenhuma doação.</p>
      ) : (
        <ul aria-label="Minhas doações" className="space-y-4">
          {intents.map((intent) => (
            <li
              key={intent.id}
              aria-label={`Doação para ${institutionName(intent)}`}
              className="space-y-4 rounded-xl border border-slate-200 p-5"
            >
              <div>
                <h2 className="text-xl font-bold">{institutionName(intent)}</h2>
                <p className="text-slate-600">
                  Necessidade de {intent.need_title.toLocaleLowerCase("pt-BR")}
                </p>
                {intent.message && <p className="mt-2 whitespace-pre-line">{intent.message}</p>}
              </div>
              <Timeline intent={intent} />
              {intent.scheduled_for && (
                <p className="text-sm text-slate-600">
                  Entrega agendada para {formatDate(intent.scheduled_for)}
                </p>
              )}
              {intent.status === "delivery_scheduled" && (
                <button
                  type="button"
                  disabled={action.pending}
                  onClick={() => action.run(() => deliverIntent(intent.id).then(replace))}
                  className="rounded-full border border-slate-500 px-5 py-3 font-bold"
                >
                  Marcar como entregue
                </button>
              )}
              {["registered", "in_contact", "delivery_scheduled"].includes(intent.status) && (
                <button
                  type="button"
                  disabled={action.pending}
                  onClick={() => setCancelling(intent)}
                  className="ml-3 rounded-full border border-slate-500 px-5 py-3 font-bold"
                >
                  Cancelar
                </button>
              )}
              {action.errorMessage && <ErrorMessage message={action.errorMessage} />}
            </li>
          ))}
        </ul>
      )}
      {cancelling && (
        <ConfirmDialog
          title="Cancelar doação?"
          message={`Deseja cancelar sua doação para ${institutionName(cancelling)}?`}
          confirmLabel="Cancelar doação"
          pending={action.pending}
          errorMessage={action.errorMessage}
          onCancel={() => {
            if (!action.pending) setCancelling(null);
          }}
          onConfirm={() =>
            action.run(() =>
              cancelIntent(cancelling.id).then((updated) => {
                replace(updated);
                setCancelling(null);
              }),
            )
          }
        />
      )}
    </section>
  );
}
