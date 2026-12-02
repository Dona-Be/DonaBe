import type { DonationIntent, DonationIntentStatus } from "../api/intents";
import { formatDate, formatDateTime } from "../format";
import { intentStatusLabels } from "../pages/intentLabels";

interface DonationStepsProps {
  intent: DonationIntent;
  statusId: string;
}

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
  ];
}

function CheckMark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4" fill="none">
      <path
        d="M5 12.5l4.5 4.5L19 7.5"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function circleClass(index: number, current: number): string {
  if (index > current) return "border-2 border-slate-300 bg-white";
  if (index < current) return "bg-sky-700 text-white";
  return "bg-sky-700 text-white ring-4 ring-sky-100";
}

function labelClass(index: number, current: number): string {
  if (index > current) return "text-slate-500";
  if (index < current) return "font-medium text-slate-900";
  return "font-bold text-sky-800";
}

export function DonationSteps({ intent, statusId }: Readonly<DonationStepsProps>) {
  if (intent.status === "cancelled") {
    const date = optionalDate(intent.cancelled_at);
    return (
      <p
        id={statusId}
        tabIndex={-1}
        className="w-fit rounded-full bg-slate-100 px-3 py-1 font-bold text-slate-700"
      >
        {date ? `Cancelada em ${date}` : "Cancelada"}
      </p>
    );
  }

  const all = steps(intent);
  // Statuses only move forward, so every earlier step was reached
  const current = all.findIndex(([status]) => status === intent.status);
  return (
    <ol aria-label="Andamento da doação" className="flex flex-col sm:flex-row">
      {all.map(([status, date], index) => (
        <li
          key={status}
          aria-current={index === current ? "step" : undefined}
          className="relative flex gap-3 pb-6 last:pb-0 sm:flex-1 sm:flex-col sm:items-center sm:gap-2 sm:pb-0 sm:text-center"
        >
          {index < all.length - 1 && (
            <span
              aria-hidden="true"
              className={`absolute top-6 bottom-0 left-[11px] w-0.5 sm:top-[11px] sm:bottom-auto sm:left-1/2 sm:h-0.5 sm:w-full ${index < current ? "bg-sky-700" : "bg-slate-300"}`}
            />
          )}
          <span
            className={`relative flex size-6 shrink-0 items-center justify-center rounded-full ${circleClass(index, current)}`}
          >
            {index <= current && <CheckMark />}
          </span>
          <span className="min-w-0 pt-0.5 text-sm sm:pt-0">
            <span className={`block ${labelClass(index, current)}`}>
              {intentStatusLabels[status]}
            </span>
            {date && <span className="block whitespace-nowrap text-slate-600">{date}</span>}
          </span>
        </li>
      ))}
    </ol>
  );
}
