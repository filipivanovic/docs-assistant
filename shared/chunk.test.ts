import { describe, expect, it } from "vitest";
import { chunkPage, pagePath, slugify } from "./chunk";

const BASE = "https://nuxt.com/docs/4.x";

const page = `---
title: 'useFetch'
description: 'Fetch data.'
---

This composable wraps [\`useAsyncData\`](/docs/api/composables/use-async-data) and \`$fetch\`.

::note
It returns reactive refs.
::

:read-more{to="/docs/getting-started/data-fetching"}

## Usage

\`\`\`ts [app/pages/index.vue]
// ## not a heading inside code
const { data } = await useFetch('/api/modules')
\`\`\`

### \`server\` option

Whether to fetch the data on the server (defaults to \`true\`).
`;

describe("pagePath", () => {
  it("strips number prefixes and the extension", () => {
    expect(pagePath("4.api/2.composables/use-fetch.md")).toBe("api/composables/use-fetch");
  });
  it("maps index pages to their folder", () => {
    expect(pagePath("2.directory-structure/index.md")).toBe("directory-structure");
  });
});

describe("slugify", () => {
  it("builds anchors like the docs site", () => {
    expect(slugify("`server` option")).toBe("server-option");
    expect(slugify("What's new?")).toBe("whats-new");
  });
});

describe("chunkPage", () => {
  const sections = chunkPage("4.api/2.composables/use-fetch.md", page, BASE);

  it("makes one section per heading, plus the intro", () => {
    expect(sections.map((s) => s.heading)).toEqual(["Overview", "Usage", "server option"]);
    expect(sections.map((s) => s.id)).toEqual([
      "api/composables/use-fetch#overview",
      "api/composables/use-fetch#usage",
      "api/composables/use-fetch#server-option",
    ]);
  });

  it("links each section to its anchor on the docs site", () => {
    expect(sections[0]!.url).toBe(`${BASE}/api/composables/use-fetch`);
    expect(sections[2]!.url).toBe(`${BASE}/api/composables/use-fetch#server-option`);
    expect(sections[0]!.page).toBe("useFetch");
  });

  it("turns docs components into plain text and keeps link labels", () => {
    const intro = sections[0]!.text;
    expect(intro).toContain("This composable wraps `useAsyncData` and `$fetch`.");
    expect(intro).toContain("Note:\nIt returns reactive refs.");
    expect(intro).toContain("Read more: /docs/getting-started/data-fetching");
    expect(intro).not.toContain("::");
  });

  it("does not split on # lines inside code blocks", () => {
    expect(sections[1]!.text).toContain("// ## not a heading inside code");
  });

  it("splits very long sections without breaking code blocks", () => {
    const long = `---\ntitle: Long\n---\n\n## Big\n\n${"Some paragraph text here. ".repeat(40)}\n\n\`\`\`ts\n${"const x = 1\n\nconst y = 2\n".repeat(80)}\`\`\`\n\n${"More text. ".repeat(200)}`;
    const parts = chunkPage("long.md", long, BASE);
    expect(parts.length).toBeGreaterThan(1);
    for (const p of parts) expect((p.text.match(/```/g) ?? []).length % 2).toBe(0);
    expect(new Set(parts.map((p) => p.id)).size).toBe(parts.length);
  });
});
