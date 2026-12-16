/**
 * Keyword search over the docs sections (BM25 via MiniSearch). It runs in
 * code, costs nothing and takes a few milliseconds; Claude only reads what
 * it returns.
 */
import MiniSearch from "minisearch";
import type { Section } from "../../shared/chunk";

export interface Docs {
  source: string;
  commit: string;
  sections: Section[];
}

let docs: Docs | null = null;
let index: MiniSearch<Section> | null = null;
let byId = new Map<string, Section>();

/** Use this index. Scripts and tests pass the JSON they read from disk. */
export function setDocs(data: Docs): Docs {
  docs = data;
  byId = new Map(data.sections.map((s) => [s.id, s]));
  index = null;
  return data;
}

/**
 * Loads server/assets/sections.json through Nitro's server assets. They are
 * bundled as raw data, so the build never parses the docs text as code.
 */
export async function ensureDocs(): Promise<Docs> {
  if (docs) return docs;
  // Outside Nitro (scripts run with tsx) there is no storage layer: read the file.
  if (typeof useStorage === "undefined") {
    const { readFileSync } = await import("node:fs");
    return setDocs(JSON.parse(readFileSync("server/assets/sections.json", "utf8")) as Docs);
  }
  const data = await useStorage("assets:server").getItem<Docs>("sections.json");
  if (!data) throw new Error("Docs index missing: run `npm run index`.");
  return setDocs(typeof data === "string" ? (JSON.parse(data) as Docs) : data);
}

const STOP = new Set(
  "a an and are as at be but by can do does for from how i if in into is it its me my of on or should so that the their then there these this to use using want was what when where which while who why will with without you your nuxt".split(
    " ",
  ),
);

/** "useAsyncData" -> ["useasyncdata", "use", "async", "data"], so both spellings match. */
function tokenize(text: string): string[] {
  const out: string[] = [];
  for (const word of text.split(/[^\p{L}\p{N}$_]+/u)) {
    if (!word) continue;
    out.push(word.toLowerCase());
    const parts = word.split(/(?<=[a-z0-9])(?=[A-Z])|_/).filter(Boolean);
    if (parts.length > 1) out.push(...parts.map((p) => p.toLowerCase()));
  }
  return out;
}

function processTerm(term: string): string | null {
  return STOP.has(term) || term.length < 2 ? null : term;
}

function getIndex(): MiniSearch<Section> {
  if (index) return index;
  if (!docs) throw new Error("Docs not loaded: call ensureDocs() or setDocs() first.");
  index = new MiniSearch<Section>({
    fields: ["page", "heading", "text"],
    storeFields: [],
    tokenize,
    processTerm,
    searchOptions: { boost: { page: 3, heading: 2 }, prefix: (t) => t.length > 3, fuzzy: (t) => (t.length > 5 ? 0.15 : 0) },
  });
  index.addAll(docs.sections);
  return index;
}

export interface Hit {
  section: Section;
  score: number;
}

/**
 * Best sections for a question. At most `perPage` sections come from one
 * page, so one long page can't crowd out the rest.
 */
export function searchDocs(query: string, limit = 6, perPage = 2): Hit[] {
  const results = getIndex().search(query, { combineWith: "OR" });
  const hits: Hit[] = [];
  const pages = new Map<string, number>();
  for (const r of results) {
    const section = byId.get(r.id as string)!;
    const page = section.id.split("#")[0]!;
    const n = pages.get(page) ?? 0;
    if (n >= perPage) continue;
    pages.set(page, n + 1);
    hits.push({ section, score: r.score });
    if (hits.length >= limit) break;
  }
  return hits;
}
