import MarkdownIt from "markdown-it";

// html: false escapes any HTML in the model's answer, so it can't inject markup.
const md = new MarkdownIt({ html: false, linkify: false, breaks: false });

const defaultLink = md.renderer.rules.link_open ?? ((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options));
md.renderer.rules.link_open = (tokens, idx, options, env, self) => {
  tokens[idx]!.attrSet("target", "_blank");
  tokens[idx]!.attrSet("rel", "noopener noreferrer");
  return defaultLink(tokens, idx, options, env, self);
};

/** Renders the answer and turns [n] markers (outside code) into citation buttons. */
export function renderAnswer(text: string): string {
  // Glue each marker to the word before it, so a lone number never wraps onto the next line.
  const html = md.render(text.replace(/\s+(\[\d{1,2}\])/g, "$1"));
  return html
    .split(/(<pre[\s\S]*?<\/pre>|<code>[\s\S]*?<\/code>)/)
    .map((part, i) =>
      i % 2 === 1
        ? part
        : part.replace(/\[(\d{1,2})\]/g, (_, n: string) => `\u2060<button type="button" class="cite" data-n="${n}" aria-label="Show source ${n}">${n}</button>`),
    )
    .join("");
}
