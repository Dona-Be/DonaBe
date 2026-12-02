import { useState, type SubmitEvent } from "react";
import { SetupStep } from "../components/SetupStep";
import type { Role } from "../types/user";
import { DonorForm } from "./DonorForm";
import { ManagerForm } from "./ManagerForm";

const OPTION_CLASS =
  "flex h-20 cursor-pointer items-center rounded-xl border border-slate-500 px-6 text-xl " +
  "font-bold has-checked:border-sky-700 has-checked:bg-sky-100 has-checked:ring-1 " +
  "has-checked:ring-sky-700 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 " +
  "has-focus-visible:outline-sky-700";

const OPTIONS: { role: Role; label: string }[] = [
  { role: "donor", label: "Quero doar" },
  { role: "manager", label: "Represento uma instituição" },
];

export function ProfileSetup() {
  const [role, setRole] = useState<Role>("donor");
  const [choosing, setChoosing] = useState(true);

  if (!choosing) {
    const onBack = () => setChoosing(true);
    return role === "donor" ? <DonorForm onBack={onBack} /> : <ManagerForm onBack={onBack} />;
  }

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setChoosing(false);
  }

  return (
    <SetupStep step={2} title="Seus interesses" submitLabel="Continuar" onSubmit={handleSubmit}>
      <fieldset className="space-y-3">
        <legend className="sr-only">Como você vai usar o DonaBe?</legend>
        {OPTIONS.map((option) => (
          <label key={option.role} className={OPTION_CLASS}>
            <input
              type="radio"
              name="role"
              className="sr-only"
              checked={role === option.role}
              onChange={() => setRole(option.role)}
            />
            {option.label}
          </label>
        ))}
      </fieldset>
      <p className="text-slate-600">Esta escolha não pode ser alterada depois.</p>
    </SetupStep>
  );
}
