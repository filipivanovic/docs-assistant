<script setup lang="ts">
import type { VerifiedCitation } from "~~/server/utils/verify";

const props = defineProps<{ citation: VerifiedCitation | null; total: number }>();
const emit = defineEmits<{ step: [delta: number]; close: [] }>();

const parts = computed(() => {
  const c = props.citation;
  if (!c) return null;
  const t = c.section.text;
  return { before: t.slice(0, c.start), quote: t.slice(c.start, c.end), after: t.slice(c.end) };
});

const scroller = ref<HTMLElement | null>(null);
watch(
  () => props.citation,
  async () => {
    await nextTick();
    const mark = scroller.value?.querySelector("mark");
    mark?.scrollIntoView({ block: "center", behavior: "smooth" });
  },
);
</script>

<template>
  <aside class="flex h-full flex-col bg-night text-night-ink">
    <header class="flex items-center justify-between gap-3 border-b border-night-line px-5 py-4">
      <div class="min-w-0">
        <p class="text-[11px] font-semibold uppercase tracking-[0.14em] text-night-muted">Source</p>
        <p v-if="citation" class="truncate text-[15px] font-semibold">
          {{ citation.section.page }}
          <span class="font-normal text-night-muted">› {{ citation.section.heading }}</span>
        </p>
        <p v-else class="text-[15px] text-night-muted">Click a numbered marker in an answer</p>
      </div>
      <div class="flex shrink-0 items-center gap-1">
        <template v-if="citation && total > 1">
          <button class="rounded-md px-2 py-1 text-night-muted hover:bg-night-2 hover:text-night-ink" aria-label="Previous source" @click="emit('step', -1)">←</button>
          <span class="font-mono text-xs text-night-muted">{{ citation.n }}/{{ total }}</span>
          <button class="rounded-md px-2 py-1 text-night-muted hover:bg-night-2 hover:text-night-ink" aria-label="Next source" @click="emit('step', 1)">→</button>
        </template>
        <button class="ml-1 rounded-md px-2 py-1 text-night-muted hover:bg-night-2 hover:text-night-ink lg:hidden" aria-label="Close source" @click="emit('close')">✕</button>
      </div>
    </header>

    <div v-if="parts && citation" ref="scroller" class="min-h-0 flex-1 overflow-y-auto px-5 py-5">
      <div class="mb-4 flex items-center gap-2 rounded-lg bg-night-2 px-3 py-2 text-[13px]">
        <span class="inline-block size-2 rounded-full bg-[#5fd39a]"></span>
        <span class="text-night-muted">Quote found word for word in this section</span>
      </div>
      <pre class="source-text whitespace-pre-wrap break-words font-mono text-[13px] leading-[1.7] text-night-ink/80">{{ parts.before }}<mark class="quote">{{ parts.quote }}</mark>{{ parts.after }}</pre>
    </div>
    <div v-else class="flex flex-1 items-center justify-center px-8 text-center text-sm leading-relaxed text-night-muted">
      Every answer is built from quotes. Each quote is checked against the docs before you see it, and shown here in context.
    </div>

    <footer v-if="citation" class="border-t border-night-line px-5 py-3">
      <a :href="citation.section.url" target="_blank" rel="noopener noreferrer" class="text-[13px] font-semibold text-[#9db0ff] hover:underline">
        Open this section on nuxt.com ↗
      </a>
    </footer>
  </aside>
</template>
