import { useState } from "react";
import { getIntentContact } from "../api/contacts";
import {
  contactIntent,
  listReceivedIntents,
  receiveIntent,
  scheduleIntent,
  type DonationIntent,
  type DonationIntentStatus,
} from "../api/intents";
import { ActionRow } from "../components/ActionRow";
import { PrimaryButton, SecondaryButton } from "../components/Button";
import { CancelIntentDialog } from "../components/CancelIntentDialog";
import { DonationSteps } from "../components/DonationSteps";
import { ErrorMessage } from "../components/ErrorMessage";
import { TextField } from "../components/TextField";
import { WhatsAppContactButton } from "../components/WhatsAppContactButton";
import { isConflict } from "../errors";
import { useAction } from "../hooks/useAction";
import { useIntents } from "../hooks/useIntents";
import { useStatusFocus } from "../hooks/useStatusFocus";
import { FILTER_CLASS } from "./InstitutionNeeds";
import { activeStatuses, institutionName, intentStatusLabels } from "./intentLabels";

const TITLE_ID = "received-intents-title";

const statuses: DonationIntentStatus[] = [
  "registered",
  "in_contact",
  "delivery_scheduled",
  "delivered",
  "received",
  "cancelled",
];

function localNow(): string {
  const now = new Date();
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
  return now.toISOString().slice(0, 16);
}

function ScheduleForm({
  intent,
  onDone,
  onClose,
}: Readonly<{
  intent: DonationIntent;
  onDone: (intent: DonationIntent) => void;
  onClose: () => void;
}>) {
  const { errorMessage, pending, run } = useAction();
  const [scheduledFor, setScheduledFor] = useState("");

  return (
    <form
      aria-label="Agendar entrega"
      onSubmit={(event) => {
        event.preventDefault();
        run(async () => {
          onDone(await scheduleIntent(intent.id, new Date(scheduledFor).toISOString()));
        });
      }}
      className="space-y-3"
    >
      <TextField
        label="Data da entrega"
        type="datetime-local"
        min={localNow()}
        value={scheduledFor}
        onChange={(event) => setScheduledFor(event.target.value)}
      />
      {errorMessage && <ErrorMessage message={errorMessage} />}
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <SecondaryButton disabled={pending} onClick={onClose}>
          Voltar
        </SecondaryButton>
        <PrimaryButton disabled={pending}>Agendar entrega</PrimaryButton>
      </div>
    </form>
  );
}

function IntentHeading({ intent }: Readonly<{ intent: DonationIntent }>) {
  return (
    <div className="wrap-anywhere">
      <h2 className="text-xl font-bold">{intent.need_title}</h2>
      <p className="text-slate-600">{institutionName(intent)}</p>
      {intent.message && (
        <div className="mt-3">
          <p className="text-sm font-bold text-slate-600">Mensagem do doador</p>
          <p className="whitespace-pre-line">{intent.message}</p>
        </div>
      )}
    </div>
  );
}

interface IntentCardProps {
  intent: DonationIntent;
  statusId: string;
  action: ReturnType<typeof useAction>;
  onUpdate: (intent: DonationIntent) => void;
  onCancel: (intent: DonationIntent) => void;
  onConflict: () => void;
}

function IntentCard({
  intent,
  statusId,
  action,
  onUpdate,
  onCancel,
  onConflict,
}: Readonly<IntentCardProps>) {
  const [scheduling, setScheduling] = useState(false);

  function change(request: (id: number) => Promise<DonationIntent>) {
    action.run(async () => {
      try {
        onUpdate(await request(intent.id));
      } catch (error) {
        if (isConflict(error)) onConflict();
        throw error;
      }
    });
  }

  // The API hides the donor phone once the interest is cancelled
  return (
    <li
      aria-label={`Interesse ${String(intent.id)}`}
      className="space-y-5 rounded-xl border border-slate-200 p-4 sm:p-5"
    >
      <ActionRow
        actions={
          !scheduling &&
          intent.status !== "cancelled" && (
            <>
              <WhatsAppContactButton
                label="Contatar doador"
                noPhoneHint="O doador não cadastrou telefone."
                load={() => getIntentContact(intent.id)}
              />
              {intent.status === "registered" && (
                <SecondaryButton disabled={action.pending} onClick={() => change(contactIntent)}>
                  Em contato
                </SecondaryButton>
              )}
              {intent.status === "in_contact" && (
                <SecondaryButton disabled={action.pending} onClick={() => setScheduling(true)}>
                  Agendar entrega
                </SecondaryButton>
              )}
              {intent.status === "delivered" && (
                <SecondaryButton disabled={action.pending} onClick={() => change(receiveIntent)}>
                  Confirmar recebimento
                </SecondaryButton>
              )}
              {activeStatuses.includes(intent.status) && (
                <SecondaryButton disabled={action.pending} onClick={() => onCancel(intent)}>
                  Cancelar
                </SecondaryButton>
              )}
            </>
          )
        }
      >
        <IntentHeading intent={intent} />
      </ActionRow>
      {scheduling && (
        <ScheduleForm
          intent={intent}
          onDone={(updated) => {
            onUpdate(updated);
            setScheduling(false);
          }}
          onClose={() => setScheduling(false)}
        />
      )}
      <DonationSteps intent={intent} statusId={statusId} />
    </li>
  );
}

export function ReceivedIntents() {
  const { intents, loading, loadError, replace, reload } = useIntents(listReceivedIntents);
  const [filter, setFilter] = useState<DonationIntentStatus | "all">("all");
  const [cancelling, setCancelling] = useState<DonationIntent | null>(null);
  const action = useAction();
  const { statusId, focusStatus } = useStatusFocus(TITLE_ID);

  function done(updated: DonationIntent) {
    action.setErrorMessage(null);
    replace(updated);
  }

  if (loading) return <output className="block">Carregando interesses…</output>;
  if (loadError) return <ErrorMessage message={loadError} />;

  const shown = filter === "all" ? intents : intents.filter((intent) => intent.status === filter);

  return (
    <section className="space-y-5 rounded border border-slate-200 bg-white p-6 sm:p-8">
      <h1 id={TITLE_ID} tabIndex={-1} className="text-3xl font-extrabold">
        Interesses recebidos
      </h1>
      <fieldset aria-label="Filtrar por status" className="flex flex-wrap gap-2">
        <button
          type="button"
          aria-pressed={filter === "all"}
          onClick={() => setFilter("all")}
          className={FILTER_CLASS}
        >
          Todos <span className="font-bold">{intents.length}</span>
        </button>
        {statuses.map((status) => (
          <button
            key={status}
            type="button"
            aria-pressed={filter === status}
            onClick={() => setFilter(status)}
            className={FILTER_CLASS}
          >
            {intentStatusLabels[status]}{" "}
            <span className="font-bold">
              {intents.filter((intent) => intent.status === status).length}
            </span>
          </button>
        ))}
      </fieldset>
      {action.errorMessage && <ErrorMessage message={action.errorMessage} />}
      {shown.length === 0 ? (
        <p className="text-slate-600">Nenhum interesse recebido neste status.</p>
      ) : (
        <ul aria-label="Lista de interesses" className="space-y-4">
          {shown.map((intent) => (
            <IntentCard
              key={intent.id}
              intent={intent}
              statusId={statusId(intent.id)}
              action={action}
              onUpdate={done}
              onCancel={setCancelling}
              onConflict={reload}
            />
          ))}
        </ul>
      )}
      {cancelling && (
        <CancelIntentDialog
          intent={cancelling}
          title="Cancelar interesse?"
          message={`Deseja cancelar o interesse em ${cancelling.need_title}?`}
          confirmLabel="Cancelar interesse"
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
