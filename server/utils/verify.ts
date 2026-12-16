/**
 * Checks every quote the model gives against the section it names, using
 * llm-quote-check. Quotes that are not in the docs are dropped, and the [n]
 * markers in the answer are renumbered to match what is left.
 */
import { createIndex, findQuote, type QuoteIndex } from "llm-quote-check";
import type { Section } from "../../shared/chunk";

export interface RawCitation {
  section_id: string;
  quote: string;
}

export interface VerifiedCitation {
  n: number;
  section: Section;
  quote: string;
  /** Offsets of the quote in section.text, for highlighting. */
  start: number;
  end: number;
}

export interface Verified {
  answer: string;
  citations: VerifiedCitation[];
  /** Citations dropped because the quote is not in the named section. */
  removed: { section_id: string; quote: string; reason: "unknown_section" | "not_found" }[];
}

const indexCache = new WeakMap<Section, QuoteIndex>();
function indexFor(section: Section): QuoteIndex {
  let idx = indexCache.get(section);
  if (!idx) {
    idx = createIndex(section.text);
    indexCache.set(section, idx);
  }
  return idx;
}

/** Matches [1], [2][3] and [1, 2] style markers. */
const MARKER = /\[(\d+(?:\s*,\s*\d+)*)\]/g;

export function verifyCitations(answer: string, raw: RawCitation[], sections: Map<string, Section>): Verified {
  const kept: VerifiedCitation[] = [];
  const removed: Verified["removed"] = [];
  const renumber = new Map<number, number>();

  raw.forEach((c, i) => {
    const section = sections.get(c.section_id);
    if (!section) {
      removed.push({ ...c, reason: "unknown_section" });
      return;
    }
    const match = findQuote(indexFor(section), c.quote, { minLength: 8 });
    if (!match) {
      removed.push({ ...c, reason: "not_found" });
      return;
    }
    // The same passage cited twice (or a quote inside an earlier one) keeps one number.
    const dup = kept.find((k) => k.section === section && match.start >= k.start && match.end <= k.end);
    if (dup) {
      renumber.set(i + 1, dup.n);
      return;
    }
    const n = kept.length + 1;
    renumber.set(i + 1, n);
    kept.push({ n, section, quote: match.text, start: match.start, end: match.end });
  });

  const text = answer
    .replace(MARKER, (_, nums: string) => {
      const mapped = [...new Set(nums.split(",").map((s) => renumber.get(Number(s.trim()))).filter((n): n is number => n !== undefined))];
      return mapped.map((n) => `[${n}]`).join("");
    })
    // A dropped marker can leave a space before punctuation.
    .replace(/ +([.,;:!?])/g, "$1")
    .trim();

  return { answer: text, citations: kept, removed };
}
