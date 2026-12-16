import { z } from "zod";
import { answerQuestion, describeError } from "../utils/assistant";
import { BUDGET_MESSAGE, overBudget, recordSpend } from "../utils/budget";

const Body = z.object({
  question: z.string().trim().min(3).max(500),
  history: z
    .array(z.object({ question: z.string().max(500), answer: z.string().max(4000) }))
    .max(3)
    .default([]),
});

/** Simple in-memory limit: enough for a public demo on one server instance. */
const WINDOW_MS = 10 * 60 * 1000;
const MAX_REQUESTS = 20;
const hits = new Map<string, number[]>();

export default defineEventHandler(async (event) => {
  const ip = getRequestIP(event, { xForwardedFor: true }) ?? "local";
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  hits.set(ip, recent);
  if (recent.length > MAX_REQUESTS) {
    throw createError({ statusCode: 429, statusMessage: "Too many questions. Try again in a few minutes." });
  }

  if (overBudget()) throw createError({ statusCode: 503, statusMessage: BUDGET_MESSAGE });

  const parsed = Body.safeParse(await readBody(event).catch(() => null));
  if (!parsed.success) throw createError({ statusCode: 400, statusMessage: "Invalid request." });

  try {
    const result = await answerQuestion(parsed.data.question, parsed.data.history);
    recordSpend(result.usage.costUsd);
    return result;
  } catch (err) {
    const { status, message } = describeError(err);
    throw createError({ statusCode: status, statusMessage: message });
  }
});
