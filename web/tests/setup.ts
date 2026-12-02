import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach, expect } from "vitest";
import { currentApi, fakeApi } from "./support/fakeApi";

beforeEach(() => {
  fakeApi({});
});

afterEach(() => {
  cleanup();
  expect(currentApi().unanswered).toEqual([]);
});
