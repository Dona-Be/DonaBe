import { useId } from "react";
import { Link } from "react-router";
import type { InstitutionVerdict } from "../../api/institutions";
import type { SearchResult } from "../../api/search";
import { causeLabels } from "../../causes";
import { formatDistance } from "../../format";
import { institutionTypeLabels } from "../../pages/institutionLabels";
import { routes } from "../../routes";

const VERIFIED_VERDICTS = new Set<InstitutionVerdict>(["likely_charity", "nonprofit"]);

// A CSS check with an empty alternative text, so screen readers skip it.
const CHECKED_ITEM_CLASS =
  "relative pl-5 before:absolute before:left-0 before:font-bold before:content-['✓'_/_'']";

function openNeedsText(count: number): string {
  if (count === 0) return "Nenhuma necessidade aberta";
  if (count === 1) return "1 necessidade aberta";
  return `${String(count)} necessidades abertas`;
}

function MatchDetails({ score, reasons }: Readonly<{ score: number; reasons: string[] }>) {
  return (
    <div className="mt-4 rounded-lg bg-sky-50 p-3 ring-1 ring-sky-100">
      <p className="text-sm font-bold text-sky-900">{score} pontos</p>
      <ul aria-label="Motivos da pontuação" className="mt-1 space-y-0.5 text-sm text-slate-700">
        {reasons.map((reason) => (
          <li key={reason} className={`${CHECKED_ITEM_CLASS} before:text-sky-700`}>
            {reason}
          </li>
        ))}
      </ul>
    </div>
  );
}

function VerifiedBadge({ id }: Readonly<{ id: string }>) {
  return (
    <span
      id={id}
      role="img"
      aria-label="CNPJ verificado"
      title="CNPJ verificado"
      className="ml-1.5 inline-flex size-4 translate-y-0.5 items-center justify-center rounded-full bg-slate-500 align-baseline text-white"
    >
      <svg
        viewBox="0 0 16 16"
        aria-hidden="true"
        className="size-3"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.25"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M4 8.5 6.75 11 12 5.5" />
      </svg>
    </span>
  );
}

function CardHeader({ result }: Readonly<{ result: SearchResult }>) {
  const badgeId = useId();
  const name = result.trade_name ?? result.legal_name;
  const verified = VERIFIED_VERDICTS.has(result.verdict);

  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-lg leading-snug font-bold wrap-anywhere">
          <Link
            to={`${routes.institutions}/${String(result.id)}`}
            aria-label={verified ? name : undefined}
            aria-describedby={verified ? badgeId : undefined}
            className="text-slate-900 transition-colors duration-200 hover:text-sky-800 hover:underline"
          >
            {verified ? (
              <>
                {/* The last letter holds the badge on its line */}
                {name.slice(0, -1)}
                <span className="whitespace-nowrap">
                  {name.slice(-1)}
                  <VerifiedBadge id={badgeId} />
                </span>
              </>
            ) : (
              name
            )}
          </Link>
        </h2>
        <p className="mt-1 text-sm text-slate-600">{institutionTypeLabels[result.type]}</p>
      </div>
      <p className="shrink-0 rounded-full bg-slate-100 px-3 py-1 text-sm font-semibold text-slate-700">
        <span className="sr-only">Distância: </span>
        <span>{formatDistance(result.distance_km)}</span>
      </p>
    </div>
  );
}

export function ResultCard({ result }: Readonly<{ result: SearchResult }>) {
  const hasOpenNeeds = result.open_needs_count > 0;

  return (
    <li>
      <article className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm transition-colors duration-200 hover:border-sky-300">
        <CardHeader result={result} />
        {result.causes.length > 0 && (
          <ul aria-label="Causas atendidas" className="mt-3 flex flex-wrap gap-1.5">
            {result.causes.map((cause) => (
              <li
                key={cause}
                className="rounded-full bg-sky-50 px-2.5 py-0.5 text-xs text-sky-900 ring-1 ring-sky-100"
              >
                {causeLabels[cause]}
              </li>
            ))}
          </ul>
        )}
        <p
          className={`mt-3 text-sm ${hasOpenNeeds ? "font-semibold text-slate-900" : "text-slate-500"}`}
        >
          {openNeedsText(result.open_needs_count)}
        </p>
        {result.score !== null && (
          <MatchDetails score={result.score} reasons={result.match_reasons} />
        )}
      </article>
    </li>
  );
}
