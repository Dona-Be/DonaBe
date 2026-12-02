import { screen } from "@testing-library/react";
import { expect, it } from "vitest";
import type { Routes } from "../support/fakeApi";
import { asDonor, asNewcomer, asVisitor } from "../support/people";
import { renderApp } from "../support/render";

interface Row {
  label: string;
  path: string;
  session: Routes;
  routes?: Routes;
  shows: () => Promise<void>;
}

const rows: Row[] = [
  {
    label: "visitor on a private page",
    path: "/perfil",
    session: asVisitor(),
    shows: async () => {
      expect(await screen.findByRole("heading", { name: "Entrar" })).toBeTruthy();
      const link = screen.getByRole("link", { name: "Entrar com o Google" });
      expect(link.getAttribute("href")).toBe("/api/auth/login/google");
      expect(screen.getByText("Ou com e-mail")).toBeTruthy();
      expect(screen.queryByText(/Passo/)).toBeNull();
      expect(document.querySelector('img[src="/logo.svg"]')).not.toBeNull();
      expect(screen.queryByRole("alert")).toBeNull();
    },
  },
  {
    label: "visitor after a failed Google login",
    path: "/login?error=login_failed",
    session: asVisitor(),
    shows: async () => {
      expect((await screen.findByRole("alert")).textContent).toBe(
        "Não foi possível entrar com o Google. Tente novamente.",
      );
    },
  },
  {
    label: "visitor whose e-mail already has a password",
    path: "/login?error=password_account",
    session: asVisitor(),
    shows: async () => {
      expect((await screen.findByRole("alert")).textContent).toBe(
        "Este e-mail já tem senha. Entre com e-mail e senha.",
      );
      expect(screen.getByRole("link", { name: "Entrar com o Google" })).toBeTruthy();
    },
  },
  {
    label: "newcomer on the login page",
    path: "/login",
    session: asNewcomer(),
    shows: async () => {
      expect(await screen.findByRole("heading", { name: "Seus interesses" })).toBeTruthy();
      expect(screen.getByText("Passo 2 de 3")).toBeTruthy();
      const donor = screen.getByRole<HTMLInputElement>("radio", { name: "Quero doar" });
      expect(donor.checked).toBe(true);
      expect(screen.getByText("Esta escolha não pode ser alterada depois.")).toBeTruthy();
    },
  },
  {
    label: "newcomer on the signup page",
    path: "/cadastro",
    session: asNewcomer(),
    shows: async () => {
      expect(await screen.findByRole("heading", { name: "Seus interesses" })).toBeTruthy();
    },
  },
  {
    label: "donor on a manager page",
    path: "/instituicoes",
    session: asDonor(),
    routes: { "GET /api/intents/me": { status: 200, body: [] } },
    shows: async () => {
      expect(await screen.findByRole("heading", { name: "Olá, Maria Silva" })).toBeTruthy();
    },
  },
];

it.each(rows)("sends each person to the page of their state ($label)", async (row) => {
  renderApp(row.path, row.session, row.routes);

  await row.shows();
});
