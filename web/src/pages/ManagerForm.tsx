import { useState, type SubmitEvent } from "react";
import { useNavigate } from "react-router";
import { createManager } from "../api/profiles";
import { useAuth } from "../auth/useAuth";
import { PhoneField } from "../components/ProfileFields";
import { SetupStep, type DetailsStepProps } from "../components/SetupStep";
import { joinPhone, splitPhone } from "../format";
import { useAction } from "../hooks/useAction";
import { routes } from "../routes";

export function ManagerForm({ onBack }: Readonly<DetailsStepProps>) {
  const { setUser } = useAuth();
  const navigate = useNavigate();
  const { errorMessage, pending, run } = useAction();
  const [phone, setPhone] = useState(splitPhone(""));

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    run(() =>
      createManager(joinPhone(phone)).then((user) => {
        setUser(user);
        void navigate(routes.newInstitution);
      }),
    );
  }

  return (
    <SetupStep
      step={3}
      title="Contato"
      submitLabel="Concluir cadastro"
      onSubmit={handleSubmit}
      onBack={onBack}
      errorMessage={errorMessage}
      pending={pending}
    >
      <PhoneField value={phone} onChange={setPhone} />
    </SetupStep>
  );
}
