import { useState } from "react";
import { getIntentContact } from "../api/contacts";
import {
  deliverIntent,
  listMyIntents,
  type DonationIntent,
  type DonationIntentStatus,
} from "../api/intents";
import { SecondaryButton } from "../components/Button";
import { CancelIntentDialog } from "../components/CancelIntentDialog";
import { ErrorMessage } from "../components/ErrorMessage";
import { WhatsAppContactButton } from "../components/WhatsAppContactButton";
import { isConflict } from "../errors";
import { formatDate, formatDateTime } from "../format";
import { useAction } from "../hooks/useAction";
import { useIntents } from "../hooks/useIntents";
import { useStatusFocus } from "../hooks/useStatusFocus";
import { activeStatuses, institutionName, intentStatusLabels } from "./intentLabels";

function optionalDate(isoDate: string | null, format = formatDate): string | null {
  return isoDate && format(isoDate);
}

function steps(intent: DonationIntent): [DonationIntentStatus, string | null][] {
  return [
    ["registered", formatDate(intent.created_at)],
    ["in_contact", optionalDate(intent.contacted_at)],
    ["delivery_scheduled", optionalDate(intent.scheduled_for, formatDateTime)],
    ["delivered", optionalDate(intent.delivered_at)],
    ["received", optionalDate(intent.received_at)],
    ["cancelled", optionalDate(intent.cancelled_at)],
  ];
}

function Timeline({ intent }: Readonly<{ intent: DonationIntent }>) {
  const cancelled = intent.status === "cancelled";
  // A cancelled donation keeps only the steps it reached.
  const shown = steps(intent).filter(([status, date]) =>
    cancelled ? date !== null : status !== "cancelled",
  );

  return (
    <ol aria-label="Linha do tempo" className="flex flex-wrap items-start gap-2">
      {shown.map(([status, date]) => (
        <li
          key={status}
          aria-current={status === intent.status ? "step" : undefined}
          className={
            date
              ? "rounded-lg bg-sky-100 px-3 py-1 text-sm font-bold text-sky-950"
              : "rounded-lg border border-slate-300 px-3 py-1 text-sm text-slate-500"
          }
        >
          {intentStatusLabels[status]}
          {date && <span className="block text-xs font-normal">{date}</span>}
        </li>
      ))}
    </ol>
  );
}

export function MyDonations() {
  const { intents, loading, loadError, replace, reload } = useIntents(listMyIntents);
  const [cancelling, setCancelling] = useState<DonationIntent | null>(null);
  const action = useAction();
  const { statusId, focusStatus } = useStatusFocus();

  function done(updated: DonationIntent) {
    action.setErrorMessage(null);
    replace(updated);
  }

  async function deliver(id: number) {
    try {
      replace(await deliverIntent(id));
    } catch (error) {
      if (isConflict(error)) reload();
      throw error;
    }
  }

  if (loading) return <output className="block">Carregando doações…</output>;
  if (loadError) return <ErrorMessage message={loadError} />;

  return (
    <section className="space-y-5 rounded border border-slate-200 bg-white p-6 sm:p-8">
      <h1 className="text-3xl font-extrabold">Minhas doações</h1>
      {action.errorMessage && <ErrorMessage message={action.errorMessage} />}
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
                <p className="text-slate-600">Necessidade: {intent.need_title}</p>
                <p id={statusId(intent.id)} tabIndex={-1}>
                  Status: {intentStatusLabels[intent.status]}
                </p>
                {intent.message && <p className="mt-2 whitespace-pre-line">{intent.message}</p>}
              </div>
              <Timeline intent={intent} />
              <div className="flex flex-wrap gap-3 empty:hidden">
                {intent.status !== "cancelled" && (
                  <WhatsAppContactButton
                    label="Falar com a instituição"
                    noPhoneHint="A instituição não cadastrou telefone."
                    load={() => getIntentContact(intent.id)}
                  />
                )}
                {intent.status === "delivery_scheduled" && (
                  <SecondaryButton
                    disabled={action.pending}
                    onClick={() => action.run(async () => deliver(intent.id))}
                  >
                    Marcar como entregue
                  </SecondaryButton>
                )}
                {activeStatuses.includes(intent.status) && (
                  <SecondaryButton disabled={action.pending} onClick={() => setCancelling(intent)}>
                    Cancelar
                  </SecondaryButton>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {cancelling && (
        <CancelIntentDialog
          intent={cancelling}
          title="Cancelar doação?"
          message={`Deseja cancelar sua doação para ${institutionName(cancelling)}?`}
          confirmLabel="Cancelar doação"
          onDone={(updated) => {
            done(updated);
            setCancelling(null);
            focusStatus(updated.id);
          }}
          onClose={() => setCancelling(null)}
        />
      )}
    </section>
  );
}
