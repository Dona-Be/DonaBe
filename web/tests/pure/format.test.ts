import { expect, it } from "vitest";
import { formatDistance, formatRelativeTime, joinPhone } from "../../src/format";

it.each([
  {
    label: "5 s in the future",
    date: new Date(2026, 10, 25, 12, 0, 5),
    now: new Date(2026, 10, 25, 12),
    text: "agora",
  },
  {
    label: "Tuesday 23:00 seen on Thursday 05:00",
    date: new Date(2026, 10, 24, 23),
    now: new Date(2026, 10, 26, 5),
    text: "anteontem",
  },
  {
    label: "6 days",
    date: new Date(2026, 10, 19, 12),
    now: new Date(2026, 10, 25, 12),
    text: "há 6 dias",
  },
  {
    label: "7 days",
    date: new Date(2026, 10, 18, 12),
    now: new Date(2026, 10, 25, 12),
    text: "18/11/2026",
  },
])("says how long ago by the calendar ($label)", ({ date, now, text }) => {
  expect(formatRelativeTime(date.toISOString(), now)).toBe(text);
});

it.each([
  { label: "10 digits", areaCode: "11", number: "9120000000", digits: "9120000000" },
  { label: "13 digits", areaCode: "11", number: "5591988887777", digits: "115591988887777" },
  { label: "empty", areaCode: "", number: "", digits: null },
])("turns a typed phone into the digits sent ($label)", ({ areaCode, number, digits }) => {
  expect(joinPhone({ areaCode, number })).toBe(digits);
});

it.each([
  { label: "0.994 km", km: 0.994, text: "990 m" },
  { label: "0.995 km", km: 0.995, text: "1 km" },
])("rounds the distance to 10 m up to 1 km ($label)", ({ km, text }) => {
  expect(formatDistance(km)).toBe(text);
});

it.each([
  {
    label: "exactly 1 hour",
    date: new Date(2026, 10, 25, 11),
    now: new Date(2026, 10, 25, 12),
    text: "há 1 hora",
  },
  {
    label: "exactly 1 day",
    date: new Date(2026, 10, 24, 12),
    now: new Date(2026, 10, 25, 12),
    text: "ontem",
  },
])("says the hour and day edges by the clock ($label)", ({ date, now, text }) => {
  expect(formatRelativeTime(date.toISOString(), now)).toBe(text);
});
