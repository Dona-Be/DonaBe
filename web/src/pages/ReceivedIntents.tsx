import { useEffect, useState, type SubmitEvent } from "react";
import {
  cancelIntent,
  contactIntent,
  listInstitutionIntents,
  receiveIntent,
  scheduleIntent,
  type DonationIntent,
  type DonationIntentStatus,
} from "../api/intents";
import { listMyInstitutions, type Institution } from "../api/institutions";
import { PrimaryButton, SecondaryButton } from "../components/Button";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { ErrorMessage } from "../components/ErrorMessage";
import { friendlyMessage } from "../errors";
import { formatDate } from "../format";
import { useAction } from "../hooks/useAction";

const statusLabels: Record<DonationIntentStatus, string> = {
  registered: "Registrados",
  in_contact: "Em contato",
  delivery_scheduled: "Entregas agendadas",
  delivered: "Entregues",
  received: "Recebidas",
  cancelled: "Canceladas",
};

const statuses: DonationIntentStatus[] = [
  "registered",
  "in_contact",
  "delivery_scheduled",
  "delivered",
  "received",
  "cancelled",
];

function institutionName(intent: DonationIntent): string {
  return intent.institution.trade_name ?? intent.institution.legal_name;
}

export function ReceivedIntents() {
  const [intents, setIntents] = useState<DonationIntent[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [filter, setFilter] = useState<DonationIntentStatus | "all">("all");
  const [scheduling, setScheduling] = useState<number | null>(null);
  const [scheduledFor, setScheduledFor] = useState("");
  const [cancelling, setCancelling] = useState<DonationIntent | null>(null);
  const action = useAction();

  useEffect(() => {
    let active = true;
    async function load() {
      const institutions: Institution[] = await listMyInstitutions();
      const lists = await Promise.all(
        institutions.map((institution) => listInstitutionIntents(institution.id)),
      );
      if (active) setIntents(lists.flat());
    }
    load()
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

  function handleSchedule(event: SubmitEvent<HTMLFormElement>, intentId: number) {
    event.preventDefault();
    if (!scheduledFor) return;
    action.run(() =>
      scheduleIntent(intentId, new Date(scheduledFor).toISOString()).then((updated) => {
        replace(updated);
        setScheduling(null);
        setScheduledFor("");
      }),
    );
  }

  if (loading) return <output className="block">Carregando interesses…</output>;
  if (loadError) return <ErrorMessage message={loadError} />;

  const shown = filter === "all" ? intents : intents.filter((intent) => intent.status === filter);

  return (
    <section className="space-y-5 rounded border border-slate-200 bg-white p-6 sm:p-8">
      <h1 className="text-3xl font-extrabold">Interesses recebidos</h1>
      <fieldset aria-label="Filtrar por status" className="flex flex-wrap gap-2">
        <button
          type="button"
          aria-pressed={filter === "all"}
          onClick={() => setFilter("all")}
          className="rounded-full border border-slate-500 px-4 py-2 aria-pressed:border-sky-700 aria-pressed:bg-sky-100"
        >
          Todos <span className="font-bold">{intents.length}</span>
        </button>
        {statuses.map((status) => (
          <button
            key={status}
            type="button"
            aria-pressed={filter === status}
            onClick={() => setFilter(status)}
            className="rounded-full border border-slate-500 px-4 py-2 aria-pressed:border-sky-700 aria-pressed:bg-sky-100"
          >
            {statusLabels[status]}{" "}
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
            <li
              key={intent.id}
              aria-label={`Interesse ${String(intent.id)}`}
              className="space-y-4 rounded-xl border border-slate-200 p-5"
            >
              <div>
                <h2 className="text-xl font-bold">{institutionName(intent)}</h2>
                <p className="text-slate-600">
                  Necessidade de {intent.need_title.toLocaleLowerCase("pt-BR")}
                </p>
                <p>Status: {statusLabels[intent.status].replace(/s$/, "")}</p>
                {intent.message && <p className="mt-2 whitespace-pre-line">{intent.message}</p>}
                {intent.scheduled_for && (
                  <p className="text-slate-600">
                    Entrega agendada para {formatDate(intent.scheduled_for)}
                  </p>
                )}
              </div>
              {intent.status === "registered" && (
                <button
                  type="button"
                  disabled={action.pending}
                  onClick={() => action.run(() => contactIntent(intent.id).then(replace))}
                  className="rounded-full border border-slate-500 px-5 py-3 font-bold"
                >
                  Em contato
                </button>
              )}
              {intent.status === "in_contact" &&
                (scheduling === intent.id ? (
                  <form
                    aria-label="Agendar entrega"
                    onSubmit={(event) => handleSchedule(event, intent.id)}
                    className="space-y-3"
                  >
                    <label htmlFor={`scheduled-${String(intent.id)}`} className="block font-bold">
                      Data da entrega
                    </label>
                    <input
                      id={`scheduled-${String(intent.id)}`}
                      type="datetime-local"
                      required
                      value={scheduledFor}
                      onChange={(event) => setScheduledFor(event.target.value)}
                      className="h-14 rounded-lg border border-slate-500 px-4"
                    />
                    <div className="flex flex-col-reverse gap-3 sm:flex-row">
                      <SecondaryButton
                        disabled={action.pending}
                        onClick={() => {
                          setScheduling(null);
                          setScheduledFor("");
                        }}
                      >
                        Cancelar
                      </SecondaryButton>
                      <PrimaryButton disabled={action.pending}>Agendar entrega</PrimaryButton>
                    </div>
                  </form>
                ) : (
                  <button
                    type="button"
                    disabled={action.pending}
                    onClick={() => setScheduling(intent.id)}
                    className="rounded-full border border-slate-500 px-5 py-3 font-bold"
                  >
                    Agendar entrega
                  </button>
                ))}
              {intent.status === "delivered" && (
                <button
                  type="button"
                  disabled={action.pending}
                  onClick={() => action.run(() => receiveIntent(intent.id).then(replace))}
                  className="rounded-full border border-slate-500 px-5 py-3 font-bold"
                >
                  Confirmar recebimento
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
            </li>
          ))}
        </ul>
      )}
      {cancelling && (
        <ConfirmDialog
          title="Cancelar interesse?"
          message={`Deseja cancelar o interesse recebido de doador #${String(cancelling.donor_id)}?`}
          confirmLabel="Cancelar interesse"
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
