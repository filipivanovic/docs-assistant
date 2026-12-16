<script setup lang="ts">
import type { AssistantResult } from "~~/server/utils/assistant";
import { renderAnswer } from "~/utils/markdown";

interface Turn {
  id: number;
  question: string;
  status: "loading" | "done" | "error";
  result?: AssistantResult;
  html?: string;
  error?: string;
}

const EXAMPLES = [
  "What is the difference between useFetch and useAsyncData?",
  "How do I add a global stylesheet to every page?",
  "How do I redirect users who are not logged in?",
  "Can I prerender some routes and server-render others?",
  "How do I deploy to Netlify with edge functions?",
];

const { data: meta } = await useFetch("/api/meta");

const turns = ref<Turn[]>([]);
const input = ref("");
const active = ref<{ turnId: number; n: number } | null>(null);
const thread = ref<HTMLElement | null>(null);
let nextId = 1;

const busy = computed(() => turns.value.some((t) => t.status === "loading"));

const activeTurn = computed(() => turns.value.find((t) => t.id === active.value?.turnId) ?? null);
const activeCitation = computed(() => activeTurn.value?.result?.citations.find((c) => c.n === active.value?.n) ?? null);

function history() {
  return turns.value
    .filter((t) => t.status === "done" && t.result)
    .slice(-3)
    .map((t) => ({ question: t.question, answer: t.result!.answer.replace(/\[\d+\]/g, "").slice(0, 4000) }));
}

async function ask(text?: string) {
  const question = (text ?? input.value).trim();
  if (question.length < 3 || busy.value) return;
  input.value = "";
  const turn: Turn = { id: nextId++, question, status: "loading" };
  const prior = history();
  turns.value.push(turn);
  await nextTick();
  thread.value?.scrollTo({ top: thread.value.scrollHeight, behavior: "smooth" });

  const t = turns.value.find((x) => x.id === turn.id)!;
  try {
    const result = await $fetch<AssistantResult>("/api/ask", { method: "POST", body: { question, history: prior } });
    t.result = result;
    t.html = renderAnswer(result.answer);
    t.status = "done";
    // On wide screens, open the first source next to the answer. On phones the sheet would cover it.
    if (result.citations.length && window.matchMedia("(min-width: 1024px)").matches) active.value = { turnId: t.id, n: 1 };
  } catch (err: unknown) {
    const e = err as { data?: { statusMessage?: string; message?: string }; statusMessage?: string };
    t.error = e.data?.statusMessage ?? e.data?.message ?? e.statusMessage ?? "Something went wrong. Try again.";
    t.status = "error";
  }
}

function onAnswerClick(turnId: number, ev: MouseEvent) {
  const btn = (ev.target as HTMLElement).closest<HTMLElement>(".cite");
  if (!btn) return;
  active.value = { turnId, n: Number(btn.dataset.n) };
}

function step(delta: number) {
  const t = activeTurn.value;
  if (!t?.result || !active.value) return;
  const total = t.result.citations.length;
  active.value = { turnId: t.id, n: ((active.value.n - 1 + delta + total) % total) + 1 };
}

// Keep the pressed state of markers in sync with the open source.
watch(active, async () => {
  await nextTick();
  document.querySelectorAll<HTMLElement>(".cite").forEach((el) => {
    const turnId = Number(el.closest<HTMLElement>("[data-turn]")?.dataset.turn);
    el.setAttribute("aria-pressed", String(turnId === active.value?.turnId && Number(el.dataset.n) === active.value?.n));
  });
});

function onKeydown(e: KeyboardEvent) {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    ask();
  }
}

function fmtMs(ms: number) {
  return `${(ms / 1000).toFixed(1)} s`;
}
</script>

<template>
  <div class="grid h-dvh lg:grid-cols-[minmax(0,1fr)_460px]">
    <main class="flex min-h-0 flex-col">
      <header class="flex items-center justify-between border-b border-line px-5 py-3 sm:px-8">
        <div class="flex items-baseline gap-3">
          <span class="text-lg font-bold tracking-tight">Docs Assistant</span>
          <span class="hidden text-sm text-muted sm:inline">answers from the docs, with proof</span>
        </div>
        <a href="https://github.com/filipivanovic/docs-assistant" target="_blank" rel="noopener noreferrer" class="text-sm font-semibold text-muted hover:text-ink">
          Source code ↗
        </a>
      </header>

      <div ref="thread" class="min-h-0 flex-1 overflow-y-auto">
        <div class="mx-auto max-w-[760px] px-5 pb-10 pt-8 sm:px-8">
          <!-- Empty state -->
          <section v-if="turns.length === 0" class="rise pt-4 sm:pt-10">
            <p class="mb-3 text-[12px] font-semibold uppercase tracking-[0.16em] text-cobalt">Demo on the Nuxt documentation</p>
            <h1 class="max-w-[16ch] text-[2.6rem] font-bold leading-[1.02] tracking-[-0.03em] sm:text-[3.4rem]">
              Ask the docs. Get the <span class="bg-mark px-1 box-decoration-clone">exact sentence</span> behind every answer.
            </h1>
            <p class="mt-5 max-w-[58ch] font-serif text-[1.1rem] leading-relaxed text-muted">
              The assistant answers only from the documentation. Each claim links to a quote, and each quote is checked word for word against the
              docs before you see it. Anything it can't back up is removed.
            </p>
            <div class="mt-8 flex flex-wrap gap-2">
              <button
                v-for="q in EXAMPLES"
                :key="q"
                class="rounded-full border border-line bg-card px-4 py-2 text-left text-[14px] transition hover:border-cobalt hover:text-cobalt"
                @click="ask(q)"
              >
                {{ q }}
              </button>
            </div>
            <p v-if="meta" class="mt-10 font-mono text-[11px] leading-relaxed text-muted">
              Index: {{ meta.pages }} pages · {{ meta.sections.toLocaleString("en") }} sections · nuxt/nuxt@{{ meta.commit.slice(0, 7) }} (MIT).
              Independent demo, not affiliated with Nuxt.
            </p>
          </section>

          <!-- Thread -->
          <article v-for="t in turns" :key="t.id" :data-turn="t.id" class="rise mb-10">
            <h2 class="mb-4 text-[1.35rem] font-semibold leading-snug tracking-[-0.01em]">{{ t.question }}</h2>

            <div v-if="t.status === 'loading'" class="rounded-xl border border-line bg-card p-5">
              <div class="relative h-1 overflow-hidden rounded-full bg-line">
                <div class="scan absolute inset-y-0 w-1/3 rounded-full bg-cobalt"></div>
              </div>
              <p class="mt-3 text-sm text-muted">Searching the docs, writing the answer, checking every quote…</p>
            </div>

            <div v-else-if="t.status === 'error'" class="rounded-xl border border-warn/30 bg-warn-soft p-4 text-[15px] text-warn">
              {{ t.error }}
            </div>

            <template v-else-if="t.result">
              <div class="mb-3 flex flex-wrap items-center gap-2 text-[12.5px] font-semibold">
                <span v-if="t.result.citations.length" class="rounded-full bg-ok-soft px-2.5 py-1 text-ok">
                  ✓ {{ t.result.citations.length }} {{ t.result.citations.length === 1 ? "quote" : "quotes" }} verified
                </span>
                <span v-if="t.result.removed" class="rounded-full bg-warn-soft px-2.5 py-1 text-warn">
                  {{ t.result.removed }} {{ t.result.removed === 1 ? "quote" : "quotes" }} removed: not found in the docs
                </span>
                <span v-if="t.result.answerable === 'no'" class="rounded-full bg-warn-soft px-2.5 py-1 text-warn">Not covered by these docs</span>
                <span v-else-if="t.result.answerable === 'partly'" class="rounded-full bg-warn-soft px-2.5 py-1 text-warn">Partly covered</span>
              </div>

              <div v-if="!t.result.grounded" class="mb-3 rounded-lg border border-warn/30 bg-warn-soft px-4 py-3 text-sm text-warn">
                No quote in this answer could be found in the docs. Don't rely on it.
              </div>

              <!-- eslint-disable-next-line vue/no-v-html -- rendered with html:false, so model output can't add markup -->
              <div class="prose-answer" @click="onAnswerClick(t.id, $event)" v-html="t.html"></div>

              <p class="mt-4 font-mono text-[11.5px] leading-relaxed text-muted">
                searched
                <template v-for="(s, i) in t.result.searches" :key="i">
                  <span v-if="i > 0"> → </span><span class="text-ink">“{{ s }}”</span>
                </template>
                · read {{ t.result.read.length }} sections · {{ fmtMs(t.result.usage.latencyMs) }} · ${{ t.result.usage.costUsd.toFixed(3) }}
              </p>

              <div v-if="t.result.follow_ups.length && t.id === turns.at(-1)?.id" class="mt-5 flex flex-wrap gap-2">
                <button
                  v-for="f in t.result.follow_ups"
                  :key="f"
                  :disabled="busy"
                  class="rounded-full border border-line bg-card px-3.5 py-1.5 text-left text-[13.5px] transition hover:border-cobalt hover:text-cobalt disabled:opacity-50"
                  @click="ask(f)"
                >
                  {{ f }}
                </button>
              </div>
            </template>
          </article>
        </div>
      </div>

      <form class="border-t border-line bg-paper px-5 py-4 sm:px-8" @submit.prevent="ask()">
        <div class="mx-auto flex max-w-[760px] items-end gap-3 rounded-2xl border border-line bg-card p-2 pl-4 focus-within:border-cobalt">
          <textarea
            v-model="input"
            rows="1"
            maxlength="500"
            placeholder="Ask a question about Nuxt…"
            class="max-h-40 min-h-[2.5rem] flex-1 resize-none overflow-hidden bg-transparent py-2 text-[15.5px] outline-none placeholder:text-muted/70"
            aria-label="Your question"
            @keydown="onKeydown"
          ></textarea>
          <button
            type="submit"
            :disabled="busy || input.trim().length < 3"
            class="rounded-xl bg-ink px-4 py-2.5 text-sm font-semibold text-paper transition hover:bg-cobalt disabled:opacity-40"
          >
            Ask
          </button>
        </div>
      </form>
    </main>

    <!-- Desktop: fixed column. Mobile: sheet that opens when a source is picked. -->
    <div class="hidden min-h-0 lg:block">
      <SourcePanel :citation="activeCitation" :total="activeTurn?.result?.citations.length ?? 0" @step="step" @close="active = null" />
    </div>
    <Transition enter-from-class="translate-y-full" leave-to-class="translate-y-full" enter-active-class="transition duration-300" leave-active-class="transition duration-200">
      <div v-if="activeCitation" class="fixed inset-x-0 bottom-0 z-20 h-[72dvh] overflow-hidden rounded-t-2xl shadow-2xl lg:hidden">
        <SourcePanel :citation="activeCitation" :total="activeTurn?.result?.citations.length ?? 0" @step="step" @close="active = null" />
      </div>
    </Transition>
  </div>
</template>
