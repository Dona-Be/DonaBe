import { describe, expect, it } from "vitest";
import { searchInstitutions } from "../src/api/search";
import { mockFetch } from "./helpers";

describe("searchInstitutions", () => {
  it("accepts the paginated response used by dev", async () => {
    mockFetch({
      "GET /api/institutions/search?strategy=nearest&page=1": {
        body: { results: [], has_more: false },
      },
    });

    await expect(searchInstitutions("strategy=nearest", 1)).resolves.toEqual({
      results: [],
      has_more: false,
    });
  });

  it("accepts the list response used by the search feature branch", async () => {
    mockFetch({
      "GET /api/institutions/search?strategy=nearest&page=1": {
        body: [{ id: 1, trade_name: "Instituição" }],
      },
    });

    await expect(searchInstitutions("strategy=nearest", 1)).resolves.toEqual({
      results: [{ id: 1, trade_name: "Instituição" }],
      has_more: false,
    });
  });
});
