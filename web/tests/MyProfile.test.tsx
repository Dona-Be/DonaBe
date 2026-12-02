import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DONOR, MANAGER, field, openProfile, requestsMade } from "./helpers";

describe("MyProfile", () => {
  it("shows the role, the e-mail and the photo, with no field to edit them", async () => {
    await openProfile(DONOR);

    expect(screen.getByText("Doador")).toBeTruthy();
    expect(screen.getByText("maria@exemplo.com")).toBeTruthy();
    expect(document.querySelector("img")?.getAttribute("src")).toBe(DONOR.picture_url);
    expect(screen.queryByDisplayValue("maria@exemplo.com")).toBeNull();
  });

  it("shows the role of a manager and no photo when the account has none", async () => {
    await openProfile(MANAGER);

    expect(screen.getByText("Gestor de instituição")).toBeTruthy();
    expect(document.querySelector("img")).toBeNull();
  });

  it("keeps a blank or too long name in the browser", async () => {
    const { user, fetchMock } = await openProfile(DONOR);

    await user.clear(field("Nome completo"));
    await user.type(field("Nome completo"), "   ");
    await user.click(screen.getByRole("button", { name: "Salvar" }));

    expect(requestsMade(fetchMock)).not.toContain("PATCH /api/profiles/me");

    await user.clear(field("Nome completo"));
    await user.paste("a".repeat(101));

    expect(field("Nome completo").value).toBe("a".repeat(100));
  });
});
