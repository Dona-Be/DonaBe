import { Link } from "react-router";
import type { SearchResult } from "../../api/search";
import { causeLabels } from "../../causes";
import { formatDistance } from "../../format";
import { institutionTypeLabels, institutionVerdictLabels } from "../../pages/institutionLabels";
import { routes } from "../../routes";

function openNeedsText(count: number): string {
  if (count === 0) return "Nenhuma necessidade aberta";
  if (count === 1) return "1 necessidade aberta";
  return `${String(count)} necessidades abertas`;
}

export function ResultCard({ result }: Readonly<{ result: SearchResult }>) {
  const name = result.trade_name ?? result.legal_name;

  return (
    <li>
      <article className="space-y-3 rounded border border-slate-200 bg-white p-6">
        <h2 className="text-xl font-bold wrap-anywhere">
          <Link
            to={`${routes.institutions}/${String(result.id)}`}
            className="text-sky-800 underline"
          >
            {name}
          </Link>
        </h2>
        <p className="text-slate-600">
          {institutionTypeLabels[result.type]} a {formatDistance(result.distance_km)} de você
        </p>
        <p className="flex flex-wrap items-center gap-2">
          {/* The search hides inactive and unlikely CNPJs, so every result was verified. */}
          <span className="rounded-full bg-emerald-100 px-3 py-1 text-sm font-bold text-emerald-900">
            CNPJ verificado
          </span>
          <span className="text-sm text-slate-600">{institutionVerdictLabels[result.verdict]}</span>
        </p>
        {result.causes.length > 0 && (
          <ul aria-label="Causas atendidas" className="flex flex-wrap gap-2">
            {result.causes.map((cause) => (
              <li key={cause} className="rounded-full bg-sky-100 px-3 py-1 text-sm text-sky-950">
                {causeLabels[cause]}
              </li>
            ))}
          </ul>
        )}
        <p className="font-semibold">{openNeedsText(result.open_needs_count)}</p>
      </article>
    </li>
  );
}
