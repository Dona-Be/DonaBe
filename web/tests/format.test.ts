import { describe, expect, it } from "vitest";
import {
  formatAddress,
  formatDateTime,
  formatDistance,
  formatPhone,
  formatPostalCode,
  formatRelativeTime,
  joinPhone,
  splitPhone,
  tidyPhone,
} from "../src/format";

describe("formatAddress", () => {
  it("joins the parts that are filled in and formats the CEP", () => {
    const address = {
      street: "Rua A",
      number: "10",
      complement: null,
      neighborhood: "Centro",
      city: "São Paulo",
      state: "SP",
      postal_code: "01310200",
    };

    expect(formatAddress(address)).toBe("Rua A, 10, Centro, São Paulo, SP, 01310-200");
  });
});

describe("formatPhone", () => {
  it.each([
    ["1120000000", "(11) 2000-0000"],
    ["11999990000", "(11) 99999-0000"],
  ])("shows %s as %s", (saved, shown) => {
    expect(formatPhone(saved)).toBe(shown);
  });
});

describe("formatPostalCode", () => {
  it.each([
    ["01310200", "01310-200"],
    [" 01.310-200 ", "01310-200"],
    ["0131020", "0131020"],
    ["013102009", "013102009"],
  ])("shows %s as %s", (typed, shown) => {
    expect(formatPostalCode(typed)).toBe(shown);
  });
});

describe("splitPhone", () => {
  it.each([
    ["11999990000", { areaCode: "11", number: "99999-0000" }],
    ["1120000000", { areaCode: "11", number: "2000-0000" }],
    ["", { areaCode: "", number: "" }],
  ])("separates the area code of %s from its number", (saved, parts) => {
    expect(splitPhone(saved)).toEqual(parts);
  });
});

describe("tidyPhone", () => {
  it.each([
    [
      { areaCode: "(11)", number: "99999 0000" },
      { areaCode: "11", number: "99999-0000" },
    ],
    [
      { areaCode: "", number: "(91) 98888-7777" },
      { areaCode: "91", number: "98888-7777" },
    ],
    [
      { areaCode: "11", number: "9120000000" },
      { areaCode: "91", number: "2000-0000" },
    ],
    [
      { areaCode: "11", number: "9999-000" },
      { areaCode: "11", number: "9999000" },
    ],
    [
      { areaCode: "11", number: "5591988887777" },
      { areaCode: "11", number: "5591988887777" },
    ],
  ])("turns %o into %o", (typed, tidy) => {
    expect(tidyPhone(typed)).toEqual(tidy);
  });
});

describe("joinPhone", () => {
  it.each([
    [{ areaCode: "11", number: "99999-0000" }, "11999990000"],
    [{ areaCode: "11", number: "(11) 99999-0000" }, "11999990000"],
    [{ areaCode: "11", number: "" }, "11"],
    [{ areaCode: "", number: "9999-000" }, "9999000"],
    [{ areaCode: "", number: "" }, null],
  ])("sends %o as %s", (phone, sent) => {
    expect(joinPhone(phone)).toBe(sent);
  });
});

describe("formatDateTime", () => {
  it("shows the local date and time", () => {
    expect(formatDateTime(new Date(2026, 11, 30, 19, 30).toISOString())).toBe("30/12/2026, 19:30");
  });
});

describe("formatRelativeTime", () => {
  const now = new Date("2026-11-25T12:00:00Z");
  const before = (milliseconds: number) => new Date(now.getTime() - milliseconds).toISOString();
  const MINUTE = 60_000;
  const HOUR = 60 * MINUTE;
  const DAY = 24 * HOUR;

  it.each([
    [30_000, "agora"],
    [5 * MINUTE, "há 5 minutos"],
    [HOUR, "há 1 hora"],
    [DAY, "ontem"],
    [3 * DAY, "há 3 dias"],
  ])("says %i ms ago as %s", (elapsed, text) => {
    expect(formatRelativeTime(before(elapsed), now)).toBe(text);
  });

  it("shows the date after a week", () => {
    const weekAgo = new Date(2026, 10, 18, 12).toISOString();
    expect(formatRelativeTime(weekAgo, new Date(2026, 10, 25, 12))).toBe("18/11/2026");
    expect(formatRelativeTime(weekAgo, new Date(2026, 10, 24, 12))).toBe("há 6 dias");
  });

  it("counts the days by the calendar", () => {
    const tuesdayNight = new Date(2026, 10, 24, 23).toISOString();
    expect(formatRelativeTime(tuesdayNight, new Date(2026, 10, 26, 5))).toBe("anteontem");
  });

  it("treats a date slightly in the future as now", () => {
    expect(formatRelativeTime(before(-5_000), now)).toBe("agora");
  });
});

describe("formatDistance", () => {
  it.each([
    [0.487, "490 m"],
    [0.004, "0 m"],
    [0.999, "1 km"],
    [3.24, "3,2 km"],
    [12, "12 km"],
  ])("formats %s km as %s", (km, expected) => {
    expect(formatDistance(km)).toBe(expected);
  });
});
