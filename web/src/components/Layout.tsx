import { Link, Outlet } from "react-router";
import { logout } from "../api/auth";
import { useAuth } from "../auth/useAuth";
import { useAction } from "../hooks/useAction";
import { routes } from "../routes";
import { ErrorMessage } from "./ErrorMessage";
import { Logo } from "./Logo";
import { NotificationBell } from "./NotificationBell";

const BLOCK_DIVIDER = "hidden lg:block";
const LINK_DIVIDER = "hidden sm:block";

function Divider({ className = "" }: Readonly<{ className?: string }>) {
  return <span aria-hidden="true" className={`h-8 w-px shrink-0 bg-slate-300 ${className}`} />;
}

export function Layout() {
  const { role, setUser } = useAuth();
  const { errorMessage, pending, run } = useAction();

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white px-4 sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-3 py-3">
          <Link to={routes.dashboard} className="shrink-0 text-xl">
            <Logo />
          </Link>
          <Divider className={BLOCK_DIVIDER} />
          <nav className="order-last flex w-full flex-wrap items-center justify-center gap-x-5 gap-y-1 sm:gap-x-4 whitespace-nowrap lg:order-none lg:w-auto lg:flex-1">
            <Link to={routes.dashboard} className="hover:underline">
              Início
            </Link>
            <Divider className={LINK_DIVIDER} />
            <Link to={routes.profile} className="hover:underline">
              Meu perfil
            </Link>
            {role === "donor" && (
              <>
                <Divider className={LINK_DIVIDER} />
                <Link to={routes.search} className="hover:underline">
                  Buscar instituições
                </Link>
                <Divider className={LINK_DIVIDER} />
                <Link to={routes.myDonations} className="hover:underline">
                  Minhas doações
                </Link>
              </>
            )}
            {role === "manager" && (
              <>
                <Divider className={LINK_DIVIDER} />
                <Link to={routes.institutions} className="hover:underline">
                  Minhas instituições
                </Link>
                <Divider className={LINK_DIVIDER} />
                <Link to={routes.receivedIntents} className="hover:underline">
                  Interesses recebidos
                </Link>
              </>
            )}
          </nav>
          <Divider className={BLOCK_DIVIDER} />
          <div className="relative ml-auto flex shrink-0 items-center gap-4">
            <NotificationBell />
            <Divider />
            <button
              type="button"
              disabled={pending}
              onClick={() => run(() => logout().then(() => setUser(null)))}
              className="cursor-pointer hover:underline"
            >
              Sair
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-3xl space-y-4 p-4">
        {errorMessage && <ErrorMessage message={errorMessage} />}
        <Outlet />
      </main>
    </div>
  );
}
