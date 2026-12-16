/**
 * Answer eval. Calls the API (costs money: about $0.03-0.05 per question).
 *
 * In-scope questions (evals/questions.json):
 *   - answered: answerable is "yes" or "partly"
 *   - grounded: at least one quote verified against the docs
 *   - right page: a verified quote comes from a page that answers the question
 *   - quote precision: verified quotes / quotes the model gave
 * Out-of-scope questions (evals/out-of-scope.json): answerable must be "no".
 *
 * Usage: npm run eval [-- --limit 5]
 */
import { readFileSync, writeFileSync } from "node:fs";
import { answerQuestion, type AssistantResult } from "../server/utils/assistant";

const inScope: { q: string; pages: string[] }[] = JSON.parse(readFileSync("evals/questions.json", "utf8"));
const outOfScope: string[] = JSON.parse(readFileSync("evals/out-of-scope.json", "utf8"));
const limitArg = process.argv.indexOf("--limit");
const limit = limitArg > -1 ? Number(process.argv[limitArg + 1]) : Infinity;

type Row = { q: string; kind: "in" | "out"; pages?: string[]; result?: AssistantResult; error?: string };
const rows: Row[] = [
  ...inScope.slice(0, limit).map((x) => ({ q: x.q, kind: "in" as const, pages: x.pages })),
  ...outOfScope.slice(0, limit).map((q) => ({ q, kind: "out" as const })),
];

async function run(row: Row) {
  try {
    row.result = await answerQuestion(row.q);
  } catch (e) {
    row.error = e instanceof Error ? e.message : String(e);
  }
  const r = row.result;
  const flag = !r ? "ERROR" : row.kind === "out" ? (r.answerable === "no" ? "ok" : "FAIL") : r.grounded && r.answerable !== "no" ? "ok" : "FAIL";
  console.log(`${flag.padEnd(5)} ${row.kind} ${r ? `${r.answerable.padEnd(6)} q=${r.citations.length}/${r.citations.length + r.removed} s=${r.searches.length}` : row.error}  ${row.q}`);
}

// A few at a time, to stay well under rate limits.
const queue = [...rows];
await Promise.all(
  Array.from({ length: 3 }, async () => {
    for (let row = queue.shift(); row; row = queue.shift()) await run(row);
  }),
);

const ins = rows.filter((r) => r.kind === "in" && r.result);
const outs = rows.filter((r) => r.kind === "out" && r.result);
const pct = (n: number, d: number) => `${n}/${d} (${d ? Math.round((n / d) * 100) : 0}%)`;
const given = ins.reduce((n, r) => n + r.result!.citations.length + r.result!.removed, 0);
const kept = ins.reduce((n, r) => n + r.result!.citations.length, 0);
const rightPage = ins.filter((r) => r.result!.citations.some((c) => r.pages!.includes(c.section.id.split("#")[0]!))).length;
const all = rows.filter((r) => r.result).map((r) => r.result!);
const cost = all.reduce((n, r) => n + r.usage.costUsd, 0);
const latency = all.map((r) => r.usage.latencyMs).sort((a, b) => a - b);

const summary = {
  answered: pct(ins.filter((r) => r.result!.answerable !== "no").length, ins.length),
  grounded: pct(ins.filter((r) => r.result!.grounded && r.result!.answerable !== "no").length, ins.length),
  rightPage: pct(rightPage, ins.length),
  quotePrecision: pct(kept, given),
  usedExtraSearch: pct(ins.filter((r) => r.result!.searches.length > 1).length, ins.length),
  outOfScopeDeclined: pct(outs.filter((r) => r.result!.answerable === "no").length, outs.length),
  errors: rows.filter((r) => r.error).length,
  costUsd: Number(cost.toFixed(3)),
  medianLatencyS: Number(((latency[latency.length >> 1] ?? 0) / 1000).toFixed(1)),
};
console.log("\n", summary);
const file = `evals/results-${new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19)}.json`;
writeFileSync(file, JSON.stringify({ summary, rows }, null, 2));
console.log(`saved ${file}`);
