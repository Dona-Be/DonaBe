import { screen } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { INSTITUTION } from "./people";

export const LOOKUP = "GET /api/institutions/lookup";

const MANAGER_DETAILS = new Set([
  "id",
  "description",
  "causes",
  "phone",
  "contact_email",
  "website",
  "instagram",
  "facebook",
  "twitter",
]);

// the CNPJ lookup answers the institution without what its manager adds
export const PREVIEW = Object.fromEntries(
  Object.entries(INSTITUTION).filter(([field]) => !MANAGER_DETAILS.has(field)),
);

export async function consult(user: UserEvent): Promise<void> {
  await user.type(await screen.findByLabelText("CNPJ"), INSTITUTION.cnpj);
  await user.click(screen.getByRole("button", { name: "Consultar CNPJ" }));
}
