import { useSearchParams } from "react-router";
import { GOOGLE_LOGIN_URL } from "../api/auth";
import { SECONDARY_CLASS } from "../components/Button";
import { ErrorMessage } from "../components/ErrorMessage";
import { GoogleIcon } from "../components/GoogleIcon";
import { Logo } from "../components/Logo";

const LOGIN_FAILED_MESSAGE = "Não foi possível entrar com o Google. Tente novamente.";

export function Login() {
  const [searchParams] = useSearchParams();
  const loginFailed = searchParams.get("error") === "login_failed";

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-6 text-slate-900 sm:px-8 sm:py-10">
      <div className="mx-auto flex min-h-[calc(100vh-3rem)] max-w-6xl flex-col sm:min-h-[calc(100vh-5rem)]">
        <div className="w-fit text-2xl">
          <Logo />
        </div>

        <div className="my-auto grid overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm lg:grid-cols-2">
          <section className="relative isolate flex min-h-72 flex-col justify-between overflow-hidden bg-sky-950 p-7 text-white sm:p-10 lg:min-h-[34rem] lg:p-12">
            <div
              aria-hidden="true"
              className="absolute -top-28 -right-20 -z-10 size-80 rounded-full border-[40px] border-sky-800/40"
            />
            <div
              aria-hidden="true"
              className="absolute right-8 bottom-16 -z-10 size-36 rounded-full bg-sky-800/40 blur-2xl"
            />
            <div className="mt-12 max-w-lg lg:mt-0">
              <h1 className="text-4xl leading-tight font-extrabold sm:text-5xl">
                Sua vontade de ajudar pode chegar mais longe.
              </h1>
              <p className="mt-5 max-w-md text-lg leading-relaxed text-sky-100">
                Encontre instituições, descubra o que elas precisam e acompanhe cada doação.
              </p>
            </div>

            <ul className="mt-10 space-y-3 text-sm text-sky-100 lg:mt-0">
              <li className="flex items-center gap-3">
                <span aria-hidden="true" className="text-sky-300">
                  ✓
                </span>
                Apoie causas importantes para você
              </li>
              <li className="flex items-center gap-3">
                <span aria-hidden="true" className="text-sky-300">
                  ✓
                </span>
                Acompanhe o caminho da sua doação
              </li>
              <li className="flex items-center gap-3">
                <span aria-hidden="true" className="text-sky-300">
                  ✓
                </span>
                Cadastre sua instituição
              </li>
            </ul>
          </section>

          <section className="flex items-center justify-center p-7 sm:p-12 lg:p-14">
            <div className="w-full max-w-md">
              <h2 className="text-3xl font-extrabold sm:text-4xl">Entre no DonaBe</h2>
              <p className="mt-4 leading-relaxed text-slate-600">
                Acesse sua conta para acompanhar suas doações ou conectar sua instituição a quem
                quer ajudar.
              </p>

              <div className="mt-8 space-y-4">
                {loginFailed && <ErrorMessage message={LOGIN_FAILED_MESSAGE} />}
                <a
                  href={GOOGLE_LOGIN_URL}
                  className={`${SECONDARY_CLASS} flex w-full items-center justify-center gap-3`}
                >
                  <GoogleIcon />
                  Entrar com o Google
                </a>
              </div>
            </div>
          </section>
        </div>

        <p className="pt-6 text-center text-sm text-slate-500">
          Conectando pessoas dispostas a ajudar a instituições que fazem a diferença.
        </p>
      </div>
    </main>
  );
}
