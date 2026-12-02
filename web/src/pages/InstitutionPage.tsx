import { useEffect, useState, type ReactNode } from "react";
import { useParams } from "react-router";
import { getInstitutionContact } from "../api/contacts";
import {
  listMyIntents,
  registerIntent,
  type DonationIntent,
  type DonationIntentStatus,
} from "../api/intents";
import {
  getPublicInstitution,
  type InstitutionWithNeeds,
  type OpenNeed,
} from "../api/institutions";
import { useAuth } from "../auth/useAuth";
import { causeLabels } from "../causes";
import { ActionRow, ROW_ITEM_CLASS, ROW_LIST_CLASS } from "../components/ActionRow";
import { PRIMARY_CLASS, PrimaryButton, SecondaryButton } from "../components/Button";
import { ErrorMessage } from "../components/ErrorMessage";
import { Section } from "../components/Section";
import { WhatsAppContactButton } from "../components/WhatsAppContactButton";
import { useAction } from "../hooks/useAction";
import { useIntents } from "../hooks/useIntents";
import { friendlyMessage } from "../errors";
import { formatAddress, formatCnpj, formatPhone } from "../format";
import { institutionTypeLabels, institutionVerdictLabels } from "./institutionLabels";

const LINK_CLASS = "text-sky-800 underline";
const STATUS_CLASS =
  "flex h-14 items-center justify-center rounded-full bg-sky-100 px-6 text-center " +
  "font-semibold text-sky-900";
// As in the API, a donor may show interest again after these statuses.
const FINISHED_STATUSES: DonationIntentStatus[] = ["received", "cancelled"];

function noIntents(): Promise<DonationIntent[]> {
  return Promise.resolve([]);
}

interface InstitutionProps {
  institution: InstitutionWithNeeds;
}

function Detail({
  label,
  wide = false,
  children,
}: Readonly<{ label: string; wide?: boolean; children: ReactNode }>) {
  return (
    <div className={wide ? "sm:col-span-2" : undefined}>
      <dt className="text-sm text-slate-600">{label}</dt>
      <dd className="font-semibold wrap-anywhere">{children}</dd>
    </div>
  );
}

function AboutSection({ institution }: Readonly<InstitutionProps>) {
  return (
    <Section title="Sobre a instituição">
      <div className="space-y-4 sm:col-span-2">
        {institution.description && (
          <p className="whitespace-pre-line wrap-anywhere">{institution.description}</p>
        )}
        {institution.causes.length > 0 && (
          <ul aria-label="Causas atendidas" className="flex flex-wrap gap-2">
            {institution.causes.map((cause) => (
              <li key={cause} className="rounded-full bg-sky-100 px-4 py-2 text-sky-950">
                {causeLabels[cause]}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Section>
  );
}

function InterestForm({
  need,
  onRegistered,
  onCancel,
}: Readonly<{
  need: OpenNeed;
  onRegistered: (intent: DonationIntent) => void;
  onCancel: () => void;
}>) {
  const { errorMessage, pending, run } = useAction();
  const [message, setMessage] = useState("");

  return (
    <form
      aria-label={`Registrar interesse em ${need.title}`}
      onSubmit={(event) => {
        event.preventDefault();
        run(() => registerIntent(need.id, message.trim() || undefined).then(onRegistered));
      }}
      className="mt-4 space-y-3"
    >
      <label htmlFor={`intent-message-${String(need.id)}`} className="block font-bold">
        Mensagem (opcional)
      </label>
      <textarea
        id={`intent-message-${String(need.id)}`}
        maxLength={2000}
        rows={3}
        value={message}
        onChange={(event) => setMessage(event.target.value)}
        className="w-full rounded-lg border border-slate-500 p-4 focus:border-sky-700 focus:outline-1"
      />
      {errorMessage && <ErrorMessage message={errorMessage} />}
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <SecondaryButton disabled={pending} onClick={onCancel}>
          Cancelar
        </SecondaryButton>
        <PrimaryButton disabled={pending}>Confirmar interesse</PrimaryButton>
      </div>
    </form>
  );
}

function NeedDetails({ need }: Readonly<{ need: OpenNeed }>) {
  return (
    <>
      <h3 className="font-bold">{need.title}</h3>
      {need.quantity && <p className="text-slate-600">Quantidade: {need.quantity}</p>}
      <p className="whitespace-pre-line">{need.description}</p>
    </>
  );
}

interface DonorNeedProps {
  institutionId: number;
  need: OpenNeed;
  interested: boolean;
  canOffer: boolean;
  formOpen: boolean;
  onOpen: () => void;
  onClose: () => void;
  onRegistered: (intent: DonationIntent) => void;
}

function DonorNeed({
  institutionId,
  need,
  interested,
  canOffer,
  formOpen,
  onOpen,
  onClose,
  onRegistered,
}: Readonly<DonorNeedProps>) {
  return (
    <>
      <ActionRow
        actions={
          <>
            {interested && <p className={STATUS_CLASS}>Interesse registrado</p>}
            {canOffer && !interested && !formOpen && (
              <button type="button" onClick={onOpen} className={PRIMARY_CLASS}>
                Quero doar
              </button>
            )}
            <WhatsAppContactButton
              label="Contatar instituição"
              noPhoneHint="A instituição não cadastrou telefone."
              load={() => getInstitutionContact(institutionId, need.id)}
            />
          </>
        }
      >
        <NeedDetails need={need} />
      </ActionRow>
      {formOpen && !interested && (
        <InterestForm need={need} onRegistered={onRegistered} onCancel={onClose} />
      )}
    </>
  );
}

function NeedsSection({
  institutionId,
  needs,
}: Readonly<{ institutionId: number; needs: OpenNeed[] }>) {
  const { role } = useAuth();
  const [activeNeed, setActiveNeed] = useState<number | null>(null);
  const [registeredNeeds, setRegisteredNeeds] = useState<Set<number>>(new Set());
  const { intents, loadError } = useIntents(role === "donor" ? listMyIntents : noIntents);
  const hasInterest = (needId: number) =>
    registeredNeeds.has(needId) ||
    intents.some(
      (intent) => intent.need_id === needId && !FINISHED_STATUSES.includes(intent.status),
    );

  return (
    <Section title="Necessidades abertas">
      <div className="sm:col-span-2">
        {loadError && <ErrorMessage message={loadError} />}
        {needs.length === 0 ? (
          <p className="text-slate-600">Nenhuma necessidade aberta no momento.</p>
        ) : (
          <ul className={ROW_LIST_CLASS}>
            {needs.map((need) => (
              <li key={need.id} className={`${ROW_ITEM_CLASS} wrap-anywhere`}>
                {role === "donor" ? (
                  <DonorNeed
                    institutionId={institutionId}
                    need={need}
                    interested={hasInterest(need.id)}
                    canOffer={!loadError}
                    formOpen={activeNeed === need.id}
                    onOpen={() => setActiveNeed(need.id)}
                    onClose={() => setActiveNeed(null)}
                    onRegistered={(intent) => {
                      setRegisteredNeeds((current) => new Set(current).add(intent.need_id));
                      setActiveNeed(null);
                    }}
                  />
                ) : (
                  <NeedDetails need={need} />
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Section>
  );
}

function ContactsSection({ institution }: Readonly<InstitutionProps>) {
  const links = [
    ["Site", institution.website],
    ["Instagram", institution.instagram],
    ["Facebook", institution.facebook],
    ["X (Twitter)", institution.twitter],
  ] as const;

  return (
    <Section title="Contatos e endereço">
      <dl className="grid gap-x-4 gap-y-6 sm:col-span-2 sm:grid-cols-2">
        {institution.phone && (
          <Detail label="Telefone / WhatsApp">{formatPhone(institution.phone)}</Detail>
        )}
        {institution.contact_email && (
          <Detail label="E-mail">
            <a href={`mailto:${institution.contact_email}`} className={LINK_CLASS}>
              {institution.contact_email}
            </a>
          </Detail>
        )}
        {links.map(
          ([label, url]) =>
            url && (
              <Detail key={label} label={label}>
                <a href={url} target="_blank" rel="noreferrer" className={LINK_CLASS}>
                  {url.replace(/^https?:\/\//, "")}
                </a>
              </Detail>
            ),
        )}
        <Detail label="CNPJ">{formatCnpj(institution.cnpj)}</Detail>
        <Detail label="Endereço" wide>
          {formatAddress(institution)}
        </Detail>
      </dl>
    </Section>
  );
}

function InstitutionDetails({ institution }: Readonly<InstitutionProps>) {
  return (
    <section className="rounded border border-slate-200 bg-white p-6 sm:p-8">
      <h1 className="text-4xl font-extrabold wrap-anywhere">
        {institution.trade_name ?? institution.legal_name}
      </h1>
      <div className="my-6 rounded-lg bg-slate-100 p-4">
        <p className="text-xl font-bold">
          {institutionTypeLabels[institution.type]} em {institution.city}, {institution.state}
        </p>
        <p className="text-slate-600">{institutionVerdictLabels[institution.verdict]}</p>
        {institution.trade_name && (
          <p className="text-slate-600 wrap-anywhere">{institution.legal_name}</p>
        )}
      </div>
      <div className="divide-y divide-slate-200 border-t border-slate-200">
        <AboutSection institution={institution} />
        <NeedsSection institutionId={institution.id} needs={institution.open_needs} />
        <ContactsSection institution={institution} />
      </div>
    </section>
  );
}

export function InstitutionPage() {
  const { id = "" } = useParams();
  const validId = /^\d+$/.test(id) && Number(id) > 0;
  const [institution, setInstitution] = useState<InstitutionWithNeeds | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!validId) return;
    let active = true;
    getPublicInstitution(Number(id))
      .then((found) => {
        if (active) setInstitution(found);
      })
      .catch((error: unknown) => {
        if (active) setErrorMessage(friendlyMessage(error));
      });
    return () => {
      active = false;
    };
  }, [id, validId]);

  if (!validId) return <ErrorMessage message="Instituição não encontrada." />;
  if (errorMessage) return <ErrorMessage message={errorMessage} />;
  if (!institution) return <output className="block">Carregando instituição…</output>;
  return <InstitutionDetails institution={institution} />;
}
