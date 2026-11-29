import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DONOR_SESSION, mockFetch, renderApp, requestsMade } from "./helpers";
import { found, RESULT, search, slider, strategy } from "./search";

describe("InstitutionSearch radius", () => {
  it("searches again with the radius the slider rests on", async () => {
    const fetchMock = mockFetch({
      ...DONOR_SESSION,
      [search()]: { body: found([RESULT]) },
      [search(5)]: { body: found([{ ...RESULT, trade_name: "Mais Perto" }]) },
    });
    renderApp("/buscar");
    await screen.findByRole("heading", { name: "Amigos dos Animais" });

    fireEvent.change(slider(), { target: { value: "7" } });
    fireEvent.change(slider(), { target: { value: "5" } });

    expect(screen.getByText("5 km")).toBeTruthy();
    expect(await screen.findByRole("heading", { name: "Mais Perto" })).toBeTruthy();
    const searches = requestsMade(fetchMock).filter((request) => request.includes("/search"));
    expect(searches).toEqual([search(), search(5)]);
  });

  it("reads the radius from the address into a 1 to 20 km slider", async () => {
    mockFetch({ ...DONOR_SESSION, [search(3)]: { body: found([RESULT]) } });

    renderApp("/buscar?max_distance_km=3");

    expect(await screen.findByRole("heading", { name: "Amigos dos Animais" })).toBeTruthy();
    expect(slider().value).toBe("3");
    expect(slider().min).toBe("1");
    expect(slider().max).toBe("20");
  });

  it("goes back to the default radius from the menu link", async () => {
    mockFetch({
      ...DONOR_SESSION,
      [search()]: { body: found([RESULT]) },
      [search(15)]: { body: found([{ ...RESULT, trade_name: "Mais Longe" }]) },
    });
    const user = renderApp("/buscar");
    await screen.findByRole("heading", { name: "Amigos dos Animais" });
    fireEvent.change(slider(), { target: { value: "15" } });
    await screen.findByRole("heading", { name: "Mais Longe" });

    await user.click(screen.getByRole("link", { name: "Buscar instituições" }));

    expect(await screen.findByRole("heading", { name: "Amigos dos Animais" })).toBeTruthy();
    expect(slider().value).toBe("10");
  });

  it.each(["0", "21", "2.5", "abc"])("ignores the radius %s in the address", async (km) => {
    mockFetch({ ...DONOR_SESSION, [search()]: { body: found([RESULT]) } });

    renderApp(`/buscar?max_distance_km=${km}`);

    expect(await screen.findByRole("heading", { name: "Amigos dos Animais" })).toBeTruthy();
    expect(slider().value).toBe("10");
  });

  it("keeps the radius when the strategy changes", async () => {
    const fetchMock = mockFetch({
      ...DONOR_SESSION,
      [search(3)]: { body: found([RESULT]) },
      [search(3, "cause_text")]: { body: found([{ ...RESULT, trade_name: "Por Causa" }]) },
    });
    const user = renderApp("/buscar?max_distance_km=3");
    await screen.findByRole("heading", { name: "Amigos dos Animais" });

    await user.click(strategy("Por causa ou nome"));

    expect(await screen.findByRole("heading", { name: "Por Causa" })).toBeTruthy();
    expect(slider().value).toBe("3");
    expect(requestsMade(fetchMock)).toContain(search(3, "cause_text"));
  });
});
