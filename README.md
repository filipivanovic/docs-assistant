# Docs Assistant

**Live demo: https://docs-assistant-one.vercel.app** (runs on a small daily budget; if it is used up, run it locally)

A chat assistant that answers questions from a documentation site and shows the proof. Every claim in an answer links to a quote from the docs. Code checks every quote word for word against the docs before the answer is shown, and highlights it in context. A quote that can't be found is removed.

The demo runs on the [Nuxt documentation](https://github.com/nuxt/nuxt/tree/main/docs) (MIT): 246 pages split into 2,108 sections. The same code works for any set of Markdown docs. Independent project, not affiliated with Nuxt.

Built as a portfolio project: retrieval-augmented generation (RAG) in a Vue 3 / Nuxt app, the way a product would need it. That means cheap search in code, an agent that can search again, answers grounded in the source, verification in code, and evals.

## What it shows

| | |
|---|---|
| **Search in code first** | Each question first goes through BM25 keyword search (MiniSearch) over the docs sections. It takes milliseconds and costs nothing. Claude reads the 6 best sections. |
| **Agentic search when needed** | If those sections don't fully answer the question, Claude calls a `search_docs` tool with its own words (`stylesheet` → `global css nuxt.config`), up to 2 times. It must search before it says the docs don't cover something. |
| **Quotes checked in code** | The answer is structured output (Zod): text with `[n]` markers and a list of quotes with section IDs. Each quote is checked against its section with [llm-quote-check](https://github.com/filipivanovic/llm-quote-check), my own npm package. Quotes that aren't there, or are attributed to the wrong section, are dropped and the markers renumbered. |
| **Proof in the UI** | Click a marker and the source panel shows the docs section with the exact sentence highlighted, plus a link to the page on nuxt.com. |
| **Honest "I don't know"** | Questions outside the docs get a short "not covered" answer instead of an answer from the model's memory. Partly covered questions are labelled as such. |
| **Cost visibility** | Each answer shows what was searched, how many sections were read, latency and cost. |
| **Tests and evals** | Unit tests for chunking, search and quote verification (no API cost). A search eval with no API calls, and an answer eval on 38 questions against the real model. |

## How it works

```
Build time: scripts/build-index.ts
  Nuxt docs (Markdown) → one section per ## / ### heading, docs components turned into text
  → server/assets/sections.json

Vue 3 / Nuxt UI (app/)
  │  POST /api/ask  { question, history }
  ▼
Nitro route (server/api/ask.post.ts): validation, rate limit, daily budget
  ▼
answerQuestion (server/utils/assistant.ts)
  ├─ searchDocs(question) → 6 sections (BM25, at most 2 per page)
  ├─ Claude Opus 5.5, effort low, structured output (Zod), fallback model on refusal
  │    └─ may call search_docs(query) up to 2 times → 4 new sections each
  └─ verifyCitations: llm-quote-check finds each quote in its section;
     unverified quotes dropped, [n] markers renumbered
  ▼
answer + verified quotes with positions → answer view, source panel with highlight
```

## Run it

```bash
npm install
ant auth login        # or put ANTHROPIC_API_KEY in .env (see .env.example)
npm run dev
```

```bash
npm test              # chunking, search and verification tests, no API cost
npm run eval:search   # does search find the right page? no API cost
npm run eval          # 38 questions against the real model, about $1.30 in total
```

To rebuild the index from a newer version of the docs, see the comment at the top of `scripts/build-index.ts`, then run `npm run index`.

## Results

**Search only (no model):** for 29 of 32 questions, a page that answers it is among the 6 sections found (91%). The misses use different words than the docs, like "stylesheet" for CSS or "animate" for transitions. That is why Claude can search again.

**Answer eval** (16 Dec 2026, Claude Opus 5.5):

| | |
|---|---|
| Docs questions answered with at least one verified quote | 32/32 |
| …with a quote from a page that answers the question | 32/32 |
| Quotes found word for word in the docs | 183/183 |
| Questions where Claude searched again | 7/32 |
| Questions outside the docs declined (incl. one prompt injection) | 6/6 |
| Cost / median latency | $1.34 for 38 questions / 6.1 s |

In this run the check didn't have to remove any quote; it is there for the answer where one would be wrong. The questions are my own: 32 developer questions with the pages that answer them labelled by hand, and 6 outside the docs. That is a small set, so read these numbers as "works on typical questions", not as a benchmark.

One thing the eval runs caught: at first, for "How do I animate page changes?", the model answered "partly" and told the user to search for `pageTransition` instead of searching itself. The instructions now require a search before "partly" or "no".

## Data

The docs text comes from the [nuxt/nuxt](https://github.com/nuxt/nuxt) repository (MIT License, copyright Nuxt Team; see `server/assets/NUXT-DOCS-LICENSE`). The commit it was built from is shown in the app.

## Stack

Nuxt 4, Vue 3 (Composition API, `<script setup>`), TypeScript, Tailwind CSS 4, Anthropic TypeScript SDK, Zod, MiniSearch, llm-quote-check, markdown-it, Vitest.
