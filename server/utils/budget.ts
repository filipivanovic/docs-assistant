/**
 * Daily spend cap for a public demo, per server instance. Set
 * DEMO_DAILY_BUDGET_USD to turn it on. The hard cap is the spend limit on
 * the Anthropic Console workspace that owns the demo's API key; this one
 * just stops a single instance early with a clear message.
 */
let day = "";
let spent = 0;

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function limit(): number | null {
  const v = Number(process.env.DEMO_DAILY_BUDGET_USD);
  return Number.isFinite(v) && v > 0 ? v : null;
}

export const BUDGET_MESSAGE =
  "The live demo has used today's budget. Try again tomorrow, or run it locally from the GitHub repo.";

export function overBudget(): boolean {
  const max = limit();
  if (max === null) return false;
  if (day !== today()) {
    day = today();
    spent = 0;
  }
  return spent >= max;
}

export function recordSpend(usd: number): void {
  if (day !== today()) {
    day = today();
    spent = 0;
  }
  spent += usd;
}
