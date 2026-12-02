import { startTransition } from "react";
import { useNavigate } from "react-router";
import { logout } from "../api/auth";
import { useAuth } from "../auth/useAuth";
import { useAction } from "./useAction";

interface LeaveSignup {
  errorMessage: string | null;
  pending: boolean;
  leave: (path: string) => void;
}

export function useLeaveSignup(): LeaveSignup {
  const { setUser } = useAuth();
  const navigate = useNavigate();
  const { errorMessage, pending, run } = useAction();

  function leave(path: string) {
    run(() =>
      logout().then(() => {
        // navigations are transitions, so the user leaves in the same one
        startTransition(() => {
          setUser(null);
          void navigate(path);
        });
      }),
    );
  }

  return { errorMessage, pending, leave };
}
