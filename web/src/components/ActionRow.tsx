import type { ReactNode } from "react";

export const ROW_LIST_CLASS = "divide-y-[0.5px] divide-slate-100";
export const ROW_ITEM_CLASS = "py-5 first:pt-0 last:pb-0";

interface ActionRowProps {
  children: ReactNode;
  actions: ReactNode;
}

// Every action fills the column, so the stacked buttons share one width
export function ActionRow({ children, actions }: Readonly<ActionRowProps>) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <div className="min-w-0 flex-1 wrap-anywhere">{children}</div>
      {actions && (
        <div className="flex w-full flex-col gap-3 *:w-full sm:w-64 sm:shrink-0">{actions}</div>
      )}
    </div>
  );
}
