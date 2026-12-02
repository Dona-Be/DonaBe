import { useState, type SubmitEvent } from "react";
import { createDonor } from "../api/profiles";
import { useAuth } from "../auth/useAuth";
import type { Cause } from "../causes";
import { CausesField, PhoneField, PostalCodeField } from "../components/ProfileFields";
import { SetupStep, type DetailsStepProps } from "../components/SetupStep";
import { formatPostalCode, joinPhone, splitPhone } from "../format";
import { useAction } from "../hooks/useAction";

export function DonorForm({ onBack }: Readonly<DetailsStepProps>) {
  const { setUser } = useAuth();
  const { errorMessage, pending, run } = useAction();
  const [postalCode, setPostalCode] = useState("");
  const [phone, setPhone] = useState(splitPhone(""));
  const [preferredCauses, setPreferredCauses] = useState<Cause[]>([]);

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const donor = {
      postal_code: formatPostalCode(postalCode),
      phone: joinPhone(phone),
      preferred_causes: preferredCauses,
    };
    run(() => createDonor(donor).then(setUser));
  }

  return (
    <SetupStep
      step={3}
      title="Local e Contato"
      submitLabel="Concluir cadastro"
      onSubmit={handleSubmit}
      onBack={onBack}
      errorMessage={errorMessage}
      pending={pending}
    >
      <PostalCodeField value={postalCode} onChange={setPostalCode} />
      <PhoneField value={phone} onChange={setPhone} />
      <CausesField value={preferredCauses} onChange={setPreferredCauses} />
    </SetupStep>
  );
}
