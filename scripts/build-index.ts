/**
 * Builds server/assets/sections.json from a local copy of the Nuxt docs.
 *
 * Get the docs first (only the docs/ folder of the nuxt/nuxt repo):
 *   SHA=$(gh api repos/nuxt/nuxt/commits/main --jq .sha)
 *   mkdir .docs-src && gh api repos/nuxt/nuxt/tarball/$SHA | tar -xz -C .docs-src --strip-components=1 '*\/docs/*'
 *   echo $SHA > .docs-src/COMMIT
 */
import { readdirSync, readFileSync, statSync, writeFileSync, existsSync } from "node:fs";
import { join, relative } from "node:path";
import { chunkPage, type Section } from "../shared/chunk";

const ROOT = ".docs-src/docs";
const BASE_URL = "https://nuxt.com/docs/4.x";
// Sections that are lists of links, videos or community pages rather than docs.
const SKIP = [/^README\.md$/, /^5\.community\//, /^errors\//];

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : p.endsWith(".md") ? [p] : [];
  });
}

if (!existsSync(ROOT)) {
  console.error(`No docs at ${ROOT}. See the comment at the top of this script.`);
  process.exit(1);
}

const files = walk(ROOT)
  .map((p) => relative(ROOT, p))
  .filter((f) => !SKIP.some((re) => re.test(f)))
  .sort();
const sections: Section[] = files.flatMap((f) => chunkPage(f, readFileSync(join(ROOT, f), "utf8"), BASE_URL));
const commit = existsSync(".docs-src/COMMIT") ? readFileSync(".docs-src/COMMIT", "utf8").trim() : "unknown";

writeFileSync(
  "server/assets/sections.json",
  JSON.stringify({ source: "https://github.com/nuxt/nuxt/tree/main/docs", commit, sections }),
);
const chars = sections.reduce((n, s) => n + s.text.length, 0);
console.log(`${files.length} pages -> ${sections.length} sections, ${(chars / 1000).toFixed(0)}k chars, commit ${commit.slice(0, 7)}`);
