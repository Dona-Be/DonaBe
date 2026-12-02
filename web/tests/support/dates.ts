const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const DAY_TEXT = new Intl.DateTimeFormat("pt-BR");
const DAY_TIME_TEXT = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" });

export function minutesAgo(n: number): string {
  return new Date(Date.now() - n * MINUTE).toISOString();
}

export function daysAgo(n: number): string {
  return new Date(Date.now() - n * DAY).toISOString();
}

export function tomorrowAt(hour: number): Date {
  const today = new Date(Date.now());
  return new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1, hour);
}

export function dayText(date: Date | string): string {
  return DAY_TEXT.format(new Date(date));
}

export function dayTimeText(date: Date | string): string {
  return DAY_TIME_TEXT.format(new Date(date));
}

export function yesterdayAt(hour: number): Date {
  const today = new Date(Date.now());
  return new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1, hour);
}

// the text a datetime-local field takes, in local time
export function inputValue(date: Date): string {
  const two = (n: number) => String(n).padStart(2, "0");
  const day = `${String(date.getFullYear())}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
  return `${day}T${two(date.getHours())}:${two(date.getMinutes())}`;
}
