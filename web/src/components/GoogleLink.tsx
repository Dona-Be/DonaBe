import { GOOGLE_LOGIN_URL } from "../api/auth";
import { SECONDARY_CLASS } from "./Button";
import { GoogleIcon } from "./GoogleIcon";

export function GoogleLink({ children }: Readonly<{ children: string }>) {
  return (
    <a
      href={GOOGLE_LOGIN_URL}
      className={`${SECONDARY_CLASS} flex w-full items-center justify-center gap-3`}
    >
      <GoogleIcon />
      {children}
    </a>
  );
}
