import { cancelIntent, type DonationIntent } from "../api/intents";
import { useAction } from "../hooks/useAction";
import { ConfirmDialog } from "./ConfirmDialog";

type CancelIntentDialogProps = Readonly<{
  intent: DonationIntent;
  title: string;
  message: string;
  confirmLabel: string;
  onDone: (intent: DonationIntent) => void;
  onClose: () => void;
}>;

export function CancelIntentDialog({ intent, onDone, onClose, ...texts }: CancelIntentDialogProps) {
  const { errorMessage, pending, run } = useAction();

  return (
    <ConfirmDialog
      {...texts}
      pending={pending}
      errorMessage={errorMessage}
      onCancel={onClose}
      onConfirm={() => run(async () => onDone(await cancelIntent(intent.id)))}
    />
  );
}
