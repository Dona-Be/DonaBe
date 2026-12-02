import type { ReactNode, SubmitEvent } from "react";
import { useLeaveSignup } from "../hooks/useLeaveSignup";
import { routes } from "../routes";
import { AUTH_LINK_CLASS, AuthLayout } from "./AuthLayout";
import { PrimaryButton, SecondaryButton } from "./Button";
import { ErrorMessage } from "./ErrorMessage";

export interface DetailsStepProps {
  onBack: () => void;
}

interface SetupStepProps {
  step: number;
  title: string;
  submitLabel: string;
  onSubmit: (event: SubmitEvent<HTMLFormElement>) => void;
  // Without it, going back ends the signup
  onBack?: () => void;
  errorMessage?: string | null;
  pending?: boolean;
  children: ReactNode;
}

export function SetupStep({
  step,
  title,
  submitLabel,
  onSubmit,
  onBack,
  errorMessage = null,
  pending = false,
  children,
}: Readonly<SetupStepProps>) {
  const leaving = useLeaveSignup();
  const busy = pending || leaving.pending;

  return (
    <AuthLayout title={title} step={step}>
      <form onSubmit={onSubmit} className="space-y-6">
        {children}
        {errorMessage && <ErrorMessage message={errorMessage} />}
        <div className="flex gap-3">
          <SecondaryButton disabled={busy} onClick={onBack ?? (() => leaving.leave(routes.signUp))}>
            Voltar
          </SecondaryButton>
          <PrimaryButton disabled={busy} className="flex-1">
            {submitLabel}
          </PrimaryButton>
        </div>
      </form>
      <div className="mt-6 space-y-3">
        {leaving.errorMessage && <ErrorMessage message={leaving.errorMessage} />}
        <p className="text-center text-slate-600">
          Já tem uma conta?{" "}
          <button
            type="button"
            disabled={busy}
            onClick={() => leaving.leave(routes.login)}
            className={`${AUTH_LINK_CLASS} cursor-pointer`}
          >
            Faça login
          </button>
        </p>
      </div>
    </AuthLayout>
  );
}
