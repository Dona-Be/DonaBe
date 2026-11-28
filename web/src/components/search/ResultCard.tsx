import { Link } from "react-router";
import type { SearchResult } from "../../api/search";
import { causeLabels } from "../../causes";
import { formatDistance } from "../../format";
import { institutionTypeLabels, institutionVerdictLabels } from "../../pages/institutionLabels";
import { routes } from "../../routes";

// A check drawn by CSS, so it stays out of the text that screen readers and tests read.
const CHECKED_ITEM_CLASS =
  "relative pl-5 before:absolute before:left-0 before:font-bold before:content-['✓']";

function openNeedsText(count: number): string {
  if (count === 0) return "Nenhuma necessidade aberta";
  if (count === 1) return "1 necessidade aberta";
  return `${String(count)} necessidades abertas`;
}

// Only best_match scores the institutions and explains the score.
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

function CardHeader({ result }: Readonly<{ result: SearchResult }>) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-lg leading-snug font-bold wrap-anywhere">
          <Link
            to={`${routes.institutions}/${String(result.id)}`}
            className="text-slate-900 transition-colors duration-200 hover:text-sky-800 hover:underline"
          >
            {result.trade_name ?? result.legal_name}
          </Link>
        </h2>
        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-600">
          <span>{institutionTypeLabels[result.type]}</span>
          <span aria-hidden="true">·</span>
          {/* The search hides inactive and unlikely CNPJs, so every result was verified. */}
          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-200">
            CNPJ verificado
          </span>
          <span className="text-xs">{institutionVerdictLabels[result.verdict]}</span>
        </p>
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
