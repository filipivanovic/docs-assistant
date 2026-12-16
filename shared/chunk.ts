/**
 * Turns one Markdown docs page into searchable sections: one per ## or ###
 * heading, with the page intro as its own section. Docs components
 * (::note, :read-more, ...) are reduced to plain text, links keep only their
 * label, and code blocks are kept as they are.
 */

export interface Section {
  /** Stable id, e.g. "api/composables/use-fetch#usage". */
  id: string;
  /** Page title from the front matter. */
  page: string;
  /** Section heading; "Overview" for the text before the first heading. */
  heading: string;
  /** Public URL of the page, with the section anchor. */
  url: string;
  text: string;
}

const MAX_SECTION_CHARS = 3000;

const CALLOUTS: Record<string, string> = {
  note: "Note:",
  tip: "Tip:",
  warning: "Warning:",
  important: "Important:",
  caution: "Caution:",
  callout: "",
};

/** "4.api/2.composables/use-fetch.md" -> "api/composables/use-fetch". index pages map to their folder. */
export function pagePath(file: string): string {
  const parts = file
    .replace(/\.md$/, "")
    .split("/")
    .map((p) => p.replace(/^\d+\./, ""));
  if (parts[parts.length - 1] === "index") parts.pop();
  return parts.join("/");
}

/** Heading text -> URL anchor, the way the docs site builds it. */
export function slugify(heading: string): string {
  return heading
    .toLowerCase()
    .replace(/`/g, "")
    .replace(/[^\p{L}\p{N}\s_-]/gu, "")
    .trim()
    .replace(/\s+/g, "-");
}

function frontMatter(md: string): { title: string | null; body: string } {
  const m = md.match(/^---\n([\s\S]*?)\n---\n?/);
  if (!m) return { title: null, body: md };
  const title = m[1]!.match(/^title:\s*['"]?(.*?)['"]?\s*$/m)?.[1] ?? null;
  return { title, body: md.slice(m[0].length) };
}

/** Clean one line of prose (not code). */
function cleanLine(line: string): string | null {
  const t = line.trim();
  // Block component openers and closers: "::note", "::tip{to=...}", "::", ":::code-group".
  const block = t.match(/^:{2,}([a-z-]*)(\{.*\})?\s*$/);
  if (block) {
    const name = block[1]!;
    if (name === "read-more") {
      const to = block[2]?.match(/to="([^"]+)"/)?.[1];
      return to ? `Read more: ${to}` : null;
    }
    return name in CALLOUTS && CALLOUTS[name] ? CALLOUTS[name]! : null;
  }
  // Inline-only components on their own line: ":read-more{to=...}", ":video-accordion{...}".
  const inline = t.match(/^:([a-z-]+)(\{.*\})?\s*$/);
  if (inline) {
    if (inline[1] === "read-more") {
      const to = inline[2]?.match(/to="([^"]+)"/)?.[1];
      return to ? `Read more: ${to}` : null;
    }
    return null;
  }
  // Tables are padded with spaces for alignment; the padding is noise here.
  const compact = t.startsWith("|") ? t.replace(/ {2,}/g, " ").replace(/-{4,}/g, "---") : line;
  return compact
    .replace(/:badge\[([^\]]*)\](\{[^}]*\})?/g, "$1")
    .replace(/:br\b/g, "")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\(([^)]+)\)(\{[^}]*\})?/g, "$1");
}

/**
 * A single block (a long table or list) larger than the limit is split by
 * lines. Table parts repeat the header row so each part still reads as a table.
 */
function splitBlock(block: string): string[] {
  if (block.length <= MAX_SECTION_CHARS || block.trimStart().startsWith("```")) return [block];
  const lines = block.split("\n");
  const isTable = lines[0]!.trim().startsWith("|") && /^\s*\|?\s*:?-{2,}/.test(lines[1] ?? "");
  const header = isTable ? lines.slice(0, 2) : [];
  const body = isTable ? lines.slice(2) : lines;
  const out: string[] = [];
  let cur: string[] = [...header];
  for (const line of body) {
    if (cur.length > header.length && cur.join("\n").length + line.length > MAX_SECTION_CHARS) {
      out.push(cur.join("\n"));
      cur = [...header];
    }
    cur.push(line);
  }
  if (cur.length > header.length) out.push(cur.join("\n"));
  return out;
}

function splitLong(text: string): string[] {
  if (text.length <= MAX_SECTION_CHARS) return [text];
  const parts: string[] = [];
  let current = "";
  // Split on blank lines, but never inside a code block.
  const blocks: string[] = [];
  let buf: string[] = [];
  let inCode = false;
  for (const line of text.split("\n")) {
    if (line.trimStart().startsWith("```")) inCode = !inCode;
    if (!inCode && line.trim() === "" && buf.length) {
      blocks.push(buf.join("\n"));
      buf = [];
    } else buf.push(line);
  }
  if (buf.length) blocks.push(buf.join("\n"));
  for (const b of blocks.flatMap(splitBlock)) {
    if (current && current.length + b.length + 2 > MAX_SECTION_CHARS) {
      parts.push(current);
      current = b;
    } else current = current ? `${current}\n\n${b}` : b;
  }
  if (current) parts.push(current);
  return parts;
}

export function chunkPage(file: string, md: string, baseUrl: string): Section[] {
  const { title, body } = frontMatter(md);
  const path = pagePath(file);
  const page = title ?? path.split("/").pop() ?? path;
  const pageUrl = `${baseUrl}/${path}`;

  const raw: { heading: string; lines: string[] }[] = [{ heading: "Overview", lines: [] }];
  let inCode = false;
  for (const line of body.split("\n")) {
    if (line.trimStart().startsWith("```")) {
      inCode = !inCode;
      raw[raw.length - 1]!.lines.push(line);
      continue;
    }
    if (inCode) {
      raw[raw.length - 1]!.lines.push(line);
      continue;
    }
    const h = line.match(/^(#{2,3})\s+(.*)$/);
    if (h) {
      raw.push({ heading: h[2]!.trim(), lines: [] });
      continue;
    }
    if (/^#\s/.test(line)) continue; // a page-level H1 repeats the title
    const cleaned = cleanLine(line);
    if (cleaned !== null) raw[raw.length - 1]!.lines.push(cleaned);
  }

  const sections: Section[] = [];
  const used = new Set<string>();
  for (const r of raw) {
    const text = r.lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
    if (text.length < 40) continue;
    const anchor = r.heading === "Overview" ? "" : slugify(r.heading.replace(/[`*]/g, ""));
    const parts = splitLong(text);
    parts.forEach((part, i) => {
      let id = `${path}#${anchor || "overview"}${parts.length > 1 ? `-${i + 1}` : ""}`;
      while (used.has(id)) id += "_";
      used.add(id);
      sections.push({
        id,
        page,
        heading: r.heading.replace(/`/g, ""),
        url: anchor ? `${pageUrl}#${anchor}` : pageUrl,
        text: part,
      });
    });
  }
  return sections;
}
