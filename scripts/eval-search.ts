/**
 * Retrieval check, no API calls: for each question, is a page that answers it
 * among the sections the search returns?
 */
import { readFileSync } from "node:fs";
import { searchDocs, setDocs } from "../server/utils/search";

setDocs(JSON.parse(readFileSync("server/assets/sections.json", "utf8")));

const questions: { q: string; pages: string[] }[] = JSON.parse(readFileSync("evals/questions.json", "utf8"));
const K = Number(process.argv[2] ?? 6);
let hits = 0;
for (const { q, pages } of questions) {
  const found = searchDocs(q, K).map((h) => h.section.id.split("#")[0]!);
  const ok = found.some((p) => pages.includes(p));
  if (ok) hits++;
  else console.log(`MISS  ${q}\n      got: ${[...new Set(found)].join(", ")}`);
}
console.log(`\nhit@${K}: ${hits}/${questions.length} (${Math.round((hits / questions.length) * 100)}%)`);
