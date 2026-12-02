import { useState } from "react";
import { getIntentContact } from "../api/contacts";
import { deliverIntent, listMyIntents, type DonationIntent } from "../api/intents";
import { ActionRow } from "../components/ActionRow";
import { SecondaryButton } from "../components/Button";
import { CancelIntentDialog } from "../components/CancelIntentDialog";
import { DonationSteps } from "../components/DonationSteps";
import { ErrorMessage } from "../components/ErrorMessage";
import { WhatsAppContactButton } from "../components/WhatsAppContactButton";
import { isConflict } from "../errors";
import { useAction } from "../hooks/useAction";
import { useIntents } from "../hooks/useIntents";
import { useStatusFocus } from "../hooks/useStatusFocus";
import { activeStatuses, institutionName } from "./intentLabels";

interface DonationCardProps {
  intent: DonationIntent;
  statusId: string;
  pending: boolean;
  onDeliver: () => void;
  onCancel: () => void;
}

function DonationCard({
  intent,
  statusId,
  pending,
  onDeliver,
  onCancel,
}: Readonly<DonationCardProps>) {
  return (
    <li
      aria-label={`Doação para ${institutionName(intent)}`}
      className="space-y-5 rounded-xl border border-slate-200 p-4 sm:p-5"
    >
      <ActionRow
        actions={
          intent.status !== "cancelled" && (
            <>
              <WhatsAppContactButton
                label="Contatar instituição"
                noPhoneHint="A instituição não cadastrou telefone."
                load={() => getIntentContact(intent.id)}
              />
              {intent.status === "delivery_scheduled" && (
                <SecondaryButton disabled={pending} onClick={onDeliver}>
                  Marcar como entregue
                </SecondaryButton>
              )}
              {activeStatuses.includes(intent.status) && (
                <SecondaryButton disabled={pending} onClick={onCancel}>
                  Cancelar
                </SecondaryButton>
              )}
            </>
          )
        }
      >
        <h2 className="text-xl font-bold">{institutionName(intent)}</h2>
        <p className="text-slate-600">Necessidade: {intent.need_title}</p>
      </ActionRow>
      <DonationSteps intent={intent} statusId={statusId} />
    </li>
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
            <DonationCard
              key={intent.id}
              intent={intent}
              statusId={statusId(intent.id)}
              pending={action.pending}
              onDeliver={() => action.run(async () => deliver(intent.id))}
              onCancel={() => setCancelling(intent)}
            />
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
