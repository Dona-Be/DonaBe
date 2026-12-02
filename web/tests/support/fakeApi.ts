import { act } from "@testing-library/react";
import { vi } from "vitest";

export interface Answer {
  status: number;
  body?: unknown;
}

export interface Sent {
  url: string;
  query: URLSearchParams;
  body: unknown;
}

export interface Recorded extends Sent {
  key: string;
  credentials: RequestCredentials | undefined;
}

export class Held {
  private settle: (answer: Answer) => void = () => undefined;
  readonly answer = new Promise<Answer>((resolve) => {
    this.settle = resolve;
  });

  async release(answer: Answer): Promise<void> {
    await act(async () => {
      this.settle(answer);
      // a macrotask lets the page read the body and render
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
}

export class Offline {
  readonly offline = true;
}

export type Step = Answer | Held | Offline | ((sent: Sent) => Answer);
export type Reply = Step | Step[];
export type Routes = Record<string, Reply>;

export interface FakeApi {
  sent(key: string): unknown[];
  requests(): Recorded[];
  readonly unanswered: string[];
}

let current: FakeApi | undefined;

export function held(): Held {
  return new Held();
}

export function offline(): Offline {
  return new Offline();
}

export function currentApi(): FakeApi {
  if (!current) throw new Error("No fakeApi was created for this test");
  return current;
}

function toResponse({ status, body }: Answer): Response {
  if (body === undefined) return new Response(null, { status });
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function bodyOf(body: RequestInit["body"]): unknown {
  if (typeof body !== "string") return body ?? undefined;
  try {
    return JSON.parse(body);
  } catch {
    return body;
  }
}

function isJson(headers: RequestInit["headers"]): boolean {
  const type = new Headers(headers).get("Content-Type") ?? "";
  return /^application\/json\b/.test(type);
}

function sentOf(input: RequestInfo | URL, init: RequestInit): { key: string; sent: Sent } {
  const url = input instanceof Request ? input.url : input.toString();
  const parsed = new URL(url, "http://localhost");
  const key = `${init.method ?? "GET"} ${parsed.pathname}`;
  return { key, sent: { url, query: parsed.searchParams, body: bodyOf(init.body) } };
}

function problemsOf(key: string, init: RequestInit): string[] {
  const problems: string[] = [];
  if (init.credentials !== "include") problems.push(`${key} without credentials`);
  if (init.body != null && !isJson(init.headers)) {
    problems.push(`${key} body without JSON content type`);
  }
  return problems;
}

async function answer(step: Step, sent: Sent): Promise<Response> {
  if (step instanceof Offline) throw new TypeError("Failed to fetch");
  if (step instanceof Held) return toResponse(await step.answer);
  if (typeof step === "function") return toResponse(step(sent));
  return toResponse(step);
}

export function fakeApi(routes: Routes): FakeApi {
  const queues = new Map(
    Object.entries(routes).map(([key, reply]) => [
      key,
      Array.isArray(reply) ? [...reply] : [reply],
    ]),
  );
  const recorded: Recorded[] = [];
  const unanswered: string[] = [];

  function nextStep(key: string): Step | undefined {
    const queue = queues.get(key) ?? [];
    return queue.length > 1 ? queue.shift() : queue[0];
  }

  async function fetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
    const { key, sent } = sentOf(input, init);
    recorded.push({ ...sent, key, credentials: init.credentials });
    unanswered.push(...problemsOf(key, init));
    const step = nextStep(key);
    if (step) return answer(step, sent);
    unanswered.push(key);
    return toResponse({ status: 501, body: { detail: `No answer declared for ${key}` } });
  }

  vi.stubGlobal("fetch", fetch);
  current = {
    sent: (key) => recorded.filter((request) => request.key === key).map(({ body }) => body),
    requests: () => [...recorded],
    unanswered,
  };
  return current;
}
