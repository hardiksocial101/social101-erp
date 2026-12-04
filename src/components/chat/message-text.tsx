import { FileLink } from "@/components/viewer/file-link";
import { Fragment } from "react";

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Slack-style formatting: *bold*, _italic_, ~strike~, `code`, ``` blocks, links and @mentions.
 * Everything is built as React elements, so a message is never treated as HTML.
 */
export function MessageText({ text, names }: { text: string; names: string[] }) {
  return (
    <>
      {text.split(/```/).map((chunk, i) =>
        i % 2 === 1 ? (
          <pre key={i} className="my-1 overflow-x-auto rounded-lg border bg-muted p-2 font-mono text-xs whitespace-pre">
            {chunk.replace(/^\n|\n$/g, "")}
          </pre>
        ) : (
          <Fragment key={i}>{inline(chunk, names)}</Fragment>
        )
      )}
    </>
  );
}

function inline(text: string, names: string[]) {
  const mentions = ["channel", "here", ...[...names].sort((a, b) => b.length - a.length)].map(escape).join("|");
  const pattern = new RegExp(
    [
      "(`[^`\\n]+`)",
      "(https?:\\/\\/[^\\s<>\"']+)",
      `(@(?:${mentions}))`,
      "(?<![\\w*])(\\*[^*\\n]+\\*)(?![\\w*])",
      "(?<![\\w_])(_[^_\\n]+_)(?![\\w_])",
      "(?<![\\w~])(~[^~\\n]+~)(?![\\w~])",
    ].join("|"),
    "g"
  );

  const out: React.ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    const [whole, code, link, mention, bold, italic, strike] = match;
    out.push(text.slice(last, match.index));
    const key = match.index;
    const inner = whole.slice(1, -1);
    if (code) out.push(<code key={key} className="rounded border bg-muted px-1 font-mono text-[0.85em] text-accent-foreground">{inner}</code>);
    else if (link) out.push(<FileLink key={key} href={link} name={link} className="font-medium [overflow-wrap:anywhere] text-primary underline">{link}</FileLink>);
    else if (mention) out.push(<span key={key} className="rounded bg-accent px-1 font-semibold text-accent-foreground">{mention}</span>);
    else if (bold) out.push(<strong key={key}>{inner}</strong>);
    else if (italic) out.push(<em key={key}>{inner}</em>);
    else if (strike) out.push(<s key={key}>{inner}</s>);
    last = match.index + whole.length;
  }
  out.push(text.slice(last));
  return out;
}
