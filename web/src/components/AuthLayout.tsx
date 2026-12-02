import type { ReactNode } from "react";
import { Logo } from "./Logo";

export const AUTH_LINK_CLASS =
  "rounded font-bold text-sky-800 underline focus-visible:outline-2 focus-visible:outline-sky-700 " +
  "disabled:cursor-not-allowed disabled:opacity-60";

const STEP_COUNT = 3;
const STEPS = Array.from({ length: STEP_COUNT }, (_, index) => index + 1);

function StepIndicator({ step }: Readonly<{ step: number }>) {
  return (
    <div className="mt-10">
      <p className="text-lg font-bold text-sky-800">
        Passo {step} de {STEP_COUNT}
      </p>
      <div aria-hidden="true" className="mt-2 grid grid-cols-3 gap-2">
        {STEPS.map((current) => (
          <span
            key={current}
            className={`h-2 rounded-full ${current <= step ? "bg-sky-700" : "bg-slate-200"}`}
          />
        ))}
      </div>
    </div>
  );
}

interface AuthLayoutProps {
  title: string;
  step?: number;
  withMark?: boolean;
  children: ReactNode;
}

export function AuthLayout({ title, step, withMark, children }: Readonly<AuthLayoutProps>) {
  return (
    <main className="min-h-screen bg-white px-6 py-12 text-slate-900 sm:py-16">
      <div className="mx-auto max-w-lg">
        {withMark && <img src="/logo.svg" alt="" className="mx-auto mb-3 size-20" />}
        <p className="text-center text-3xl">
          <Logo />
        </p>
        {step !== undefined && <StepIndicator step={step} />}
        <h1 className={`${step === undefined ? "mt-10" : "mt-4"} mb-8 text-4xl font-extrabold`}>
          {title}
        </h1>
        {children}
      </div>
    </main>
  );
}
