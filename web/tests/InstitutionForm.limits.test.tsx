import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { INSTITUTION_PREVIEW, MANAGER_SESSION, field, mockFetch, renderApp } from "./helpers";

const SERVER_LIMIT = 200;
const LABELS = [
  "Site (opcional)",
  "Instagram (opcional)",
  "Facebook (opcional)",
  "Rua",
  "Número",
  "Complemento (opcional)",
  "Bairro",
  "Cidade",
];

async function openDetails() {
  const cnpj = INSTITUTION_PREVIEW.cnpj;
  mockFetch({
    ...MANAGER_SESSION,
    [`GET /api/institutions/lookup?cnpj=${cnpj}`]: { body: INSTITUTION_PREVIEW },
  });
  const user = renderApp("/instituicoes/nova");
  await user.type(await screen.findByLabelText("CNPJ"), cnpj);
  await user.click(screen.getByRole("button", { name: "Consultar CNPJ" }));
  await user.click(await screen.findByRole("button", { name: "Continuar para os detalhes" }));
  return user;
}

describe("InstitutionForm limits", () => {
  it("limits the text fields like the server", async () => {
    const user = await openDetails();

    for (const label of LABELS) {
      await user.clear(field(label));
      await user.paste("a".repeat(SERVER_LIMIT + 1));

      expect(field(label).value).toBe("a".repeat(SERVER_LIMIT));
    }
  });
});
