import { describe, expect, it } from "vitest";
import type { Section } from "../../shared/chunk";
import { verifyCitations } from "./verify";

const s1: Section = {
  id: "api/composables/use-fetch#usage",
  page: "useFetch",
  heading: "Usage",
  url: "https://example.com/use-fetch#usage",
  text: "You do not need to `await` `useFetch`. On the server, Nuxt waits for the promise to resolve before rendering.",
};
const s2: Section = {
  id: "getting-started/data-fetching#overview",
  page: "Data Fetching",
  heading: "Overview",
  url: "https://example.com/data-fetching",
  text: "`useAsyncData` is similar to `useFetch` but offers more fine-grained control.",
};
const sections = new Map([
  ["S1", s1],
  ["S2", s2],
]);

describe("verifyCitations", () => {
  it("keeps quotes that are in the named section and returns their position", () => {
    const r = verifyCitations("You don't have to await it [1].", [{ section_id: "S1", quote: "You do not need to `await` `useFetch`." }], sections);
    expect(r.citations).toHaveLength(1);
    expect(s1.text.slice(r.citations[0]!.start, r.citations[0]!.end)).toBe("You do not need to `await` `useFetch`.");
    expect(r.answer).toBe("You don't have to await it [1].");
  });

  it("drops invented quotes and renumbers the markers that are left", () => {
    const r = verifyCitations(
      "Use it in setup [1]. It caches forever [2]. useAsyncData gives more control [3].",
      [
        { section_id: "S1", quote: "Nuxt waits for the promise to resolve before rendering" },
        { section_id: "S1", quote: "useFetch caches responses forever" },
        { section_id: "S2", quote: "offers more fine-grained control" },
      ],
      sections,
    );
    expect(r.citations.map((c) => c.n)).toEqual([1, 2]);
    expect(r.answer).toBe("Use it in setup [1]. It caches forever. useAsyncData gives more control [2].");
    expect(r.removed).toEqual([{ section_id: "S1", quote: "useFetch caches responses forever", reason: "not_found" }]);
  });

  it("rejects a real quote attributed to the wrong section", () => {
    const r = verifyCitations("x [1]", [{ section_id: "S2", quote: "You do not need to `await` `useFetch`." }], sections);
    expect(r.citations).toHaveLength(0);
    expect(r.answer).toBe("x");
  });

  it("rejects unknown section ids", () => {
    const r = verifyCitations("x [1]", [{ section_id: "S9", quote: "anything at all here" }], sections);
    expect(r.removed[0]!.reason).toBe("unknown_section");
  });

  it("handles [1, 2] markers and merges duplicate quotes", () => {
    const r = verifyCitations(
      "Both [1, 2]. Again [3].",
      [
        { section_id: "S1", quote: "You do not need to `await` `useFetch`." },
        { section_id: "S2", quote: "offers more fine-grained control" },
        { section_id: "S1", quote: "you do not need to `await` `useFetch`" },
      ],
      sections,
    );
    expect(r.citations).toHaveLength(2);
    expect(r.answer).toBe("Both [1][2]. Again [1].");
  });
});
