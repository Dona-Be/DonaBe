import { screen, within } from "@testing-library/react";
import type { Need } from "../../src/api/needs";
import type { Routes } from "./fakeApi";
import { asManager, INSTITUTION } from "./people";
import { renderApp } from "./render";

export const MINE: Routes = { "GET /api/institutions/me": { status: 200, body: [INSTITUTION] } };

export function openNeeds(
  needs: Need[],
  routes: Routes = {},
  path = "/instituicoes/1/necessidades",
) {
  const listed: Routes = { "GET /api/institutions/1/needs": { status: 200, body: needs } };
  return renderApp(path, asManager(), { ...MINE, ...listed, ...routes });
}

export const button = (name: string) => screen.getByRole("button", { name });

export const field = (label: string) => screen.getByLabelText<HTMLInputElement>(label);

export function card(title: string) {
  return within(screen.getByRole("article", { name: title }));
}

export function dialog(name?: string) {
  return within(screen.getByRole("alertdialog", { name }));
}

// what lies outside the dialog, so a click there must not close it
export function outside(): HTMLElement {
  const overlay = screen.getByRole("alertdialog").parentElement;
  if (!overlay) throw new Error("dialog without overlay");
  return overlay;
}

export function filter(name: RegExp) {
  const group = within(screen.getByRole("group", { name: "Filtrar por status" }));
  return group.getByRole("button", { name });
}
