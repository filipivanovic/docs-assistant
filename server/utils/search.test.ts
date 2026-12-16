import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { searchDocs, setDocs } from "./search";

setDocs(JSON.parse(readFileSync("server/assets/sections.json", "utf8")));

const pages = (q: string, k = 6) => searchDocs(q, k).map((h) => h.section.id.split("#")[0]);

describe("searchDocs", () => {
  it("finds API pages by name, in either spelling", () => {
    expect(pages("useFetch options")).toContain("api/composables/use-fetch");
    expect(pages("how does use async data work")).toContain("api/composables/use-async-data");
  });

  it("finds guide pages from a plain question", () => {
    expect(pages("How do I show a custom error page?")).toContain("directory-structure/app/error");
  });

  it("returns at most two sections from one page", () => {
    const counts = new Map<string, number>();
    for (const p of pages("useFetch", 10)) counts.set(p!, (counts.get(p!) ?? 0) + 1);
    expect(Math.max(...counts.values())).toBeLessThanOrEqual(2);
  });
});
