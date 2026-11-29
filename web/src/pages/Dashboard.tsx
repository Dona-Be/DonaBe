import { useEffect, useState } from "react";
import { Link } from "react-router";
import { listMyInstitutions, type Institution } from "../api/institutions";
import {
  listInstitutionIntents,
  listMyIntents,
  type DonationIntent,
  type DonationIntentStatus,
} from "../api/intents";
import { useAuth } from "../auth/useAuth";
import { ErrorMessage } from "../components/ErrorMessage";
import { friendlyMessage } from "../errors";
import { formatRelativeTime } from "../format";
import { routes } from "../routes";

const statusLabels: Record<DonationIntentStatus, string> = {
  registered: "Aguardando contato",
  in_contact: "Em contato",
  delivery_scheduled: "Entrega agendada",
  delivered: "Entregue",
  received: "Recebida",
  cancelled: "Cancelada",
};

const activeStatuses: DonationIntentStatus[] = ["registered", "in_contact", "delivery_scheduled"];
const completedStatuses: DonationIntentStatus[] = ["delivered", "received"];

function loadIntents(role: "donor" | "manager"): Promise<DonationIntent[]> {
  if (role === "donor") return listMyIntents();

  return listMyInstitutions().then((institutions: Institution[]) =>
    Promise.all(institutions.map((institution) => listInstitutionIntents(institution.id))).then(
      (intents) => intents.flat(),
    ),
  );
}

function StatCard({ label, value }: Readonly<{ label: string; value: number }>) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <dt className="text-sm font-medium text-slate-600">{label}</dt>
      <dd className="mt-2 text-3xl font-extrabold text-sky-900">{value}</dd>
    </div>
  );
}

function WelcomePanel({ name, isDonor }: Readonly<{ name: string; isDonor: boolean }>) {
  return (
    <section className="rounded-2xl bg-sky-900 p-6 text-white sm:p-8">
      <p className="text-sm font-semibold uppercase tracking-wide text-sky-200">
        {isDonor ? "Painel do doador" : "Painel da instituição"}
      </p>
      <h1 className="mt-2 text-3xl font-extrabold sm:text-4xl">Olá, {name}</h1>
      <p className="mt-3 max-w-xl text-sky-100">
        {isDonor
          ? "Acompanhe suas doações e encontre uma instituição que precisa da sua ajuda."
          : "Acompanhe os interesses de doação e mantenha suas instituições em movimento."}
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Link
          to={isDonor ? routes.search : routes.newInstitution}
          className="inline-flex min-h-12 items-center justify-center rounded-full bg-sky-300 px-6 font-bold text-sky-950 hover:bg-sky-200"
        >
          {isDonor ? "Encontrar instituições" : "Cadastrar instituição"}
        </Link>
        <Link
          to={isDonor ? routes.myDonations : routes.receivedIntents}
          className="inline-flex min-h-12 items-center justify-center rounded-full border border-sky-200 px-6 font-bold text-white hover:bg-sky-800"
        >
          {isDonor ? "Minhas doações" : "Interesses recebidos"}
        </Link>
      </div>
    </section>
  );
}

interface SummaryProps {
  isDonor: boolean;
  loading: boolean;
  total: number;
  active: number;
  completed: number;
}

function Summary({ isDonor, loading, total, active, completed }: Readonly<SummaryProps>) {
  return (
    <section aria-label="Resumo das doações" className="space-y-3">
      <h2 className="text-xl font-bold">Seu resumo</h2>
      {loading ? (
        <p role="status" className="text-slate-600">
          Carregando seu resumo…
        </p>
      ) : (
        <dl className="grid gap-3 sm:grid-cols-3">
          <StatCard
            label={isDonor ? "Doações registradas" : "Interesses recebidos"}
            value={total}
          />
          <StatCard label={isDonor ? "Em andamento" : "Aguardando contato"} value={active} />
          <StatCard
            label={isDonor ? "Entregues ou recebidas" : "Doações recebidas"}
            value={completed}
          />
        </dl>
      )}
    </section>
  );
}

function ActivityEmptyState({ isDonor }: Readonly<{ isDonor: boolean }>) {
  return (
    <div className="mt-5 rounded-xl bg-slate-50 p-5">
      <p className="font-semibold">
        {isDonor ? "Suas doações aparecerão aqui." : "Os interesses recebidos aparecerão aqui."}
      </p>
      <p className="mt-1 text-sm text-slate-600">
        {isDonor
          ? "Encontre uma instituição e veja como você pode contribuir."
          : "Cadastre uma instituição para começar a receber doações."}
      </p>
    </div>
  );
}

function ActivityList({ intents }: Readonly<{ intents: DonationIntent[] }>) {
  return (
    <ul className="mt-5 divide-y divide-slate-100">
      {intents.map((intent) => (
        <li
          key={intent.id}
          className="flex flex-col gap-1 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
        >
          <div>
            <p className="font-semibold">{intent.need_title}</p>
            <p className="text-sm text-slate-600">
              {intent.institution.trade_name ?? intent.institution.legal_name}
            </p>
          </div>
          <div className="flex items-center gap-3 text-sm text-slate-600">
            <span className="rounded-full bg-sky-100 px-3 py-1 font-semibold text-sky-950">
              {statusLabels[intent.status]}
            </span>
            <time dateTime={intent.created_at}>{formatRelativeTime(intent.created_at)}</time>
          </div>
        </li>
      ))}
    </ul>
  );
}

function ActivityContent({
  intents,
  isDonor,
  loading,
}: Readonly<{ intents: DonationIntent[]; isDonor: boolean; loading: boolean }>) {
  if (loading) {
    return (
      <p role="status" className="mt-5 text-slate-600">
        Carregando atividade…
      </p>
    );
  }
  if (intents.length === 0) return <ActivityEmptyState isDonor={isDonor} />;
  return <ActivityList intents={intents} />;
}

interface RecentActivityProps {
  isDonor: boolean;
  intents: DonationIntent[];
  loading: boolean;
  loadError: string | null;
}

function RecentActivity({ isDonor, intents, loading, loadError }: Readonly<RecentActivityProps>) {
  const destination = isDonor ? routes.myDonations : routes.receivedIntents;
  const latestIntents = [...intents]
    .sort((first, second) => Date.parse(second.created_at) - Date.parse(first.created_at))
    .slice(0, 3);

  if (loadError) return null;

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold">Atividade recente</h2>
          <p className="mt-1 text-sm text-slate-600">
            {isDonor ? "Acompanhe o andamento das suas doações." : "Veja os últimos interesses."}
          </p>
        </div>
        <Link to={destination} className="font-semibold text-sky-800 underline underline-offset-2">
          Ver todas
        </Link>
      </div>
      <ActivityContent intents={latestIntents} isDonor={isDonor} loading={loading} />
    </section>
  );
}

export function Dashboard() {
  const { user, role } = useAuth();
  const [intents, setIntents] = useState<DonationIntent[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!role) return;
    let active = true;
    loadIntents(role)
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
  }, [role]);

  if (!user || !role) return null;

  const isDonor = role === "donor";
  const active = isDonor
    ? intents.filter((intent) => activeStatuses.includes(intent.status)).length
    : intents.filter((intent) => intent.status === "registered").length;
  const completed = intents.filter((intent) => completedStatuses.includes(intent.status)).length;

  return (
    <div className="space-y-6">
      <WelcomePanel name={user.name} isDonor={isDonor} />
      {loadError && <ErrorMessage message={loadError} />}
      <Summary
        isDonor={isDonor}
        loading={loading}
        total={intents.length}
        active={active}
        completed={completed}
      />
      <RecentActivity isDonor={isDonor} intents={intents} loading={loading} loadError={loadError} />
    </div>
  );
}
