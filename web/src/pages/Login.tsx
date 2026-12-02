import { useState, type SubmitEvent } from "react";
import { Link, useSearchParams } from "react-router";
import { login } from "../api/auth";
import { useAuth } from "../auth/useAuth";
import { AUTH_LINK_CLASS, AuthLayout } from "../components/AuthLayout";
import { PrimaryButton } from "../components/Button";
import { ErrorMessage } from "../components/ErrorMessage";
import { GoogleLink } from "../components/GoogleLink";
import { PasswordField } from "../components/PasswordField";
import { TextField } from "../components/TextField";
import { EMAIL_PATTERN, EMAIL_TITLE } from "../format";
import { useAction } from "../hooks/useAction";
import { routes } from "../routes";

const GOOGLE_ERRORS = new Map([
  ["login_failed", "Não foi possível entrar com o Google. Tente novamente."],
  ["password_account", "Este e-mail já tem senha. Entre com e-mail e senha."],
]);

export function Login() {
  const { setUser } = useAuth();
  const [searchParams] = useSearchParams();
  const { errorMessage, pending, run } = useAction();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const googleError = GOOGLE_ERRORS.get(searchParams.get("error") ?? "");

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    run(() => login({ email, password }).then(setUser));
  }

  return (
    <AuthLayout title="Entrar" withMark>
      <div className="space-y-4">
        <GoogleLink>Entrar com o Google</GoogleLink>
        {googleError && <ErrorMessage message={googleError} />}
      </div>
      <p className="my-8 text-center font-bold">Ou com e-mail</p>
      <form onSubmit={handleSubmit} className="space-y-6">
        <TextField
          label="E-mail"
          type="email"
          maxLength={200}
          pattern={EMAIL_PATTERN}
          title={EMAIL_TITLE}
          autoComplete="username"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <PasswordField
          label="Senha"
          autoComplete="current-password"
          maxLength={128}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        {errorMessage && <ErrorMessage message={errorMessage} />}
        <PrimaryButton disabled={pending} className="w-full">
          Entrar
        </PrimaryButton>
      </form>
      <p className="mt-6 text-center text-slate-600">
        Ainda não tem conta?{" "}
        <Link to={routes.signUp} className={AUTH_LINK_CLASS}>
          Criar conta
        </Link>
      </p>
    </AuthLayout>
  );
}
