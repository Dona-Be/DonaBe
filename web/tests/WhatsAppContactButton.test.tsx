import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { PublicContact } from "../src/api/contacts";
import { WhatsAppContactButton } from "../src/components/WhatsAppContactButton";
import { FriendlyError } from "../src/errors";
import { CONTACT } from "./intents";

const LABEL = "Falar com a instituição";
const NO_PHONE_HINT = "A instituição não cadastrou telefone.";
const NO_HINT = "";

function button(load: () => Promise<PublicContact>) {
  return <WhatsAppContactButton label={LABEL} noPhoneHint={NO_PHONE_HINT} load={load} />;
}

async function expectDisabled(description: string) {
  const found = await screen.findByRole("button", { name: LABEL, description });
  expect(found.hasAttribute("disabled")).toBe(true);
}

describe("WhatsAppContactButton", () => {
  it("opens wa.me with the pre-filled message in a new tab", async () => {
    render(button(() => Promise.resolve(CONTACT)));

    await expectDisabled(NO_HINT);
    const link = await screen.findByRole("link", { name: LABEL });
    expect(link.getAttribute("href")).toBe(
      "https://wa.me/551120000000?text=Ol%C3%A1!%20Quero%20falar%20sobre%20Cobertores.",
    );
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noreferrer");
  });

  it("disables the button and says why when there is no phone", async () => {
    render(button(() => Promise.resolve({ ...CONTACT, phone: null })));

    await expectDisabled(NO_PHONE_HINT);
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("disables the button with the reason the contact failed", async () => {
    const detail = "Necessidade não encontrada.";
    render(button(() => Promise.reject(new FriendlyError(detail, 404))));

    await expectDisabled(detail);
  });

  it("loads the contact once when the card renders again", async () => {
    const load = vi.fn(() => Promise.resolve(CONTACT));
    const again = vi.fn(() => Promise.resolve(CONTACT));
    const { rerender } = render(button(load));

    await screen.findByRole("link", { name: LABEL });
    rerender(button(again));

    expect(load).toHaveBeenCalledTimes(1);
    expect(again).not.toHaveBeenCalled();
    expect(screen.getByRole("link", { name: LABEL })).toBeTruthy();
  });
});
