import { useState, type SubmitEvent } from "react";
import { Link } from "react-router";
import { register } from "../api/auth";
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

const PASSWORD_MIN_LENGTH = 8;
const PASSWORD_MAX_LENGTH = 128;

export function SignUp() {
  const { setUser } = useAuth();
  const { errorMessage, setErrorMessage, pending, run } = useAction();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (password !== confirmation) {
      setErrorMessage("As senhas não são iguais.");
      return;
    }
    run(() => register({ name, email, password }).then(setUser));
  }

  return (
    <AuthLayout title="Conta" step={1}>
      <GoogleLink>Criar conta com o Google</GoogleLink>
      <p className="my-8 text-center font-bold">Ou com e-mail</p>
      <form onSubmit={handleSubmit} className="space-y-6">
        <TextField
          label="Nome completo"
          pattern=".*\S.*"
          title="Informe o nome completo"
          maxLength={100}
          autoComplete="name"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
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
          label="Crie uma senha"
          hint="Pelo menos 8 caracteres."
          autoComplete="new-password"
          minLength={PASSWORD_MIN_LENGTH}
          maxLength={PASSWORD_MAX_LENGTH}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        <PasswordField
          label="Confirme sua senha"
          autoComplete="new-password"
          maxLength={PASSWORD_MAX_LENGTH}
          value={confirmation}
          onChange={(event) => setConfirmation(event.target.value)}
        />
        {errorMessage && <ErrorMessage message={errorMessage} />}
        <PrimaryButton disabled={pending} className="w-full">
          Continuar
        </PrimaryButton>
      </form>
      <p className="mt-6 text-center text-slate-600">
        Já tem conta?{" "}
        <Link to={routes.login} className={AUTH_LINK_CLASS}>
          Entrar
        </Link>
      </p>
    </AuthLayout>
  );
}
