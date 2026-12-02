import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  bodySent,
  DONOR_SESSION,
  INSTITUTION,
  MANAGER_SESSION,
  mockFetch,
  renderApp,
  requestsMade,
} from "./helpers";
import { CONTACT, INSTITUTION_PAGE, INTENT, OPEN_NEED } from "./intents";

const REGISTER = "POST /api/needs/1/intents";
const CONTACT_LABEL = "Falar com a instituição";
const MINE = "GET /api/intents/me";
const PAGE_WITH_NEED = { body: { ...INSTITUTION, open_needs: [OPEN_NEED] } };
const CONTACT_RESPONSE = {
  "GET /api/institutions/1/contact?need_id=1": { body: CONTACT },
};

function needTitle(element: HTMLElement): string | null | undefined {
  return element.closest("li")?.querySelector("h3")?.textContent;
}

describe("InstitutionPage interest", () => {
  it("lets a donor register an interest with an optional message", async () => {
    const fetchMock = mockFetch({
      ...DONOR_SESSION,
      [INSTITUTION_PAGE]: PAGE_WITH_NEED,
      ...CONTACT_RESPONSE,
      [MINE]: { body: [] },
      [REGISTER]: { body: INTENT },
    });
    const user = renderApp("/instituicoes/1");
    await screen.findByRole("link", { name: CONTACT_LABEL });
    await user.click(screen.getByRole("button", { name: "Quero doar" }));
    expect(screen.queryByRole("link", { name: CONTACT_LABEL })).toBeNull();
    await user.type(screen.getByLabelText("Mensagem (opcional)"), "Posso entregar amanhã.");
    await user.click(screen.getByRole("button", { name: "Confirmar interesse" }));

    expect(await screen.findByText("Interesse registrado")).toBeTruthy();
    expect(bodySent(fetchMock, REGISTER)).toEqual({ message: "Posso entregar amanhã." });
  });

  it("shows why a repeated interest was refused", async () => {
    const detail = "Já existe um interesse ativo seu nesta necessidade.";
    mockFetch({
      ...DONOR_SESSION,
      [INSTITUTION_PAGE]: PAGE_WITH_NEED,
      ...CONTACT_RESPONSE,
      [MINE]: { body: [] },
      [REGISTER]: { status: 409, body: { detail } },
    });
    const user = renderApp("/instituicoes/1");
    await user.click(await screen.findByRole("button", { name: "Quero doar" }));
    await user.click(screen.getByRole("button", { name: "Confirmar interesse" }));

    expect((await screen.findByRole("alert")).textContent).toBe(detail);
    expect(screen.queryByText("Interesse registrado")).toBeNull();
  });

  it("does not offer a new interest while the last one is active", async () => {
    const needs = [OPEN_NEED, { ...OPEN_NEED, id: 2, title: "Fraldas" }];
    const mine = [
      { ...INTENT, status: "delivered" },
      { ...INTENT, id: 11, need_id: 2, status: "received" },
      { ...INTENT, id: 12, need_id: 2, status: "cancelled" },
    ];
    mockFetch({
      ...DONOR_SESSION,
      [INSTITUTION_PAGE]: { body: { ...INSTITUTION, open_needs: needs } },
      ...CONTACT_RESPONSE,
      "GET /api/institutions/1/contact?need_id=2": { body: CONTACT },
      [MINE]: { body: mine },
    });
    renderApp("/instituicoes/1");

    expect(needTitle(await screen.findByText("Interesse registrado"))).toBe("Cobertores");
    expect(needTitle(screen.getByRole("button", { name: "Quero doar" }))).toBe("Fraldas");
    const links = await screen.findAllByRole("link", { name: CONTACT_LABEL });
    expect(links.map(needTitle)).toEqual(["Cobertores", "Fraldas"]);
  });

  it("does not load the interests of a manager", async () => {
    const fetchMock = mockFetch({ ...MANAGER_SESSION, [INSTITUTION_PAGE]: PAGE_WITH_NEED });

    renderApp("/instituicoes/1");

    expect(await screen.findByRole("heading", { name: OPEN_NEED.title })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Quero doar" })).toBeNull();
    expect(screen.queryByRole("button", { name: CONTACT_LABEL })).toBeNull();
    expect(requestsMade(fetchMock)).not.toContain(MINE);
  });

  it("shows the load error instead of offering an interest", async () => {
    mockFetch({
      ...DONOR_SESSION,
      [INSTITUTION_PAGE]: PAGE_WITH_NEED,
      ...CONTACT_RESPONSE,
      [MINE]: { status: 500 },
    });

    renderApp("/instituicoes/1");

    expect((await screen.findByRole("alert")).textContent).toBe(
      "O servidor não conseguiu concluir a operação. Tente novamente.",
    );
    expect(screen.queryByRole("button", { name: "Quero doar" })).toBeNull();
    expect(await screen.findByRole("link", { name: CONTACT_LABEL })).toBeTruthy();
  });
});
