import { expect, it } from "vitest";
import { get } from "../../src/api/client";
import { FriendlyError } from "../../src/errors";
import { fakeApi } from "../support/fakeApi";

it("replaces a validation list with a friendly message", async () => {
  fakeApi({
    "GET /api/x": { status: 422, body: { detail: [{ loc: ["body", "name"], msg: "x" }] } },
  });

  const error: unknown = await get("/x").catch((caught: unknown) => caught);

  expect(error).toBeInstanceOf(FriendlyError);
  expect(error).toMatchObject({
    message: "Alguns dados enviados são inválidos. Revise e tente novamente.",
    httpStatus: 422,
  });
});
