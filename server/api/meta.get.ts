import { ensureDocs } from "../utils/search";

export default defineEventHandler(async () => {
  const docs = await ensureDocs();
  const pages = new Set(docs.sections.map((s) => s.id.split("#")[0]));
  return { source: docs.source, commit: docs.commit, pages: pages.size, sections: docs.sections.length };
});
