"use client";

import { useRef, useState } from "react";
import { AtSign, BarChart3, Paperclip, SendHorizontal, Sticker, X } from "lucide-react";
import { setTyping } from "@/app/actions/chat";
import { MAX_CHAT_FILE_BYTES, MAX_MESSAGE_LENGTH, STICKERS, type ChatPerson } from "@/lib/chat-types";
import { cn } from "@/lib/utils";

export function Composer({
  channelId,
  people,
  placeholder,
  onSend,
  onPoll,
}: {
  channelId: string;
  people: ChatPerson[];
  placeholder: string;
  onSend: (body: string, file: File | null) => Promise<string | null>; // resolves to an error, or null
  onPoll?: (form: FormData) => Promise<string | null>;
}) {
  const [panel, setPanel] = useState<"stickers" | "poll" | null>(null);
  const [draft, setDraft] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [query, setQuery] = useState<string | null>(null); // text after an "@" being typed
  const [highlight, setHighlight] = useState(0);
  const box = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const typedAt = useRef(0);

  const options = [...people, { id: "channel", name: "channel" }];
  const suggestions = query === null ? [] : options.filter((p) => p.name.toLowerCase().includes(query.toLowerCase())).slice(0, 6);

  function change(value: string, caret: number) {
    setDraft(value);
    const match = value.slice(0, caret).match(/(?:^|\s)@([\p{L}]*)$/u);
    setQuery(match ? match[1] : null);
    setHighlight(0);
    if (value && Date.now() - typedAt.current > 3000) {
      typedAt.current = Date.now();
      void setTyping(channelId);
    }
  }

  function mention(name: string) {
    const caret = box.current?.selectionStart ?? draft.length;
    const before = draft.slice(0, caret).replace(/@[\p{L}]*$/u, `@${name} `);
    setDraft(before + draft.slice(caret));
    setQuery(null);
    requestAnimationFrame(() => {
      box.current?.focus();
      box.current?.setSelectionRange(before.length, before.length);
    });
  }

  function choose(next: File | null) {
    if (next && next.size > MAX_CHAT_FILE_BYTES) {
      setError("Files must be 4 MB or smaller.");
      return;
    }
    setError(null);
    setFile(next);
  }

  async function submit() {
    if (sending || (!draft.trim() && !file)) return;
    setSending(true);
    setError(null);
    const problem = await onSend(draft, file);
    if (problem) setError(problem);
    else {
      setDraft("");
      setFile(null);
      if (picker.current) picker.current.value = "";
    }
    setSending(false);
    box.current?.focus();
  }

  return (
    <div className="relative p-3 pt-1">
      {suggestions.length > 0 && (
        <ul className="absolute bottom-full left-3 z-20 mb-1 w-64 overflow-hidden rounded-xl border bg-popover py-1 shadow-xl">
          {suggestions.map((p, i) => (
            <li key={p.id}>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  mention(p.name);
                }}
                className={cn("block w-full cursor-pointer px-3 py-1.5 text-left text-sm", i === highlight && "bg-accent")}
              >
                @{p.name}
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && <p role="alert" className="mb-1 text-sm text-destructive">{error}</p>}
      {panel === "stickers" && (
        <div className="mb-2 grid grid-cols-4 gap-1 rounded-2xl border bg-popover p-2 shadow-xl sm:grid-cols-6">
          {Object.entries(STICKERS).map(([id, s]) => (
            <button
              key={id}
              type="button"
              onClick={async () => {
                setPanel(null);
                const problem = await onSend(`[sticker:${id}]`, null);
                if (problem) setError(problem);
              }}
              className="flex cursor-pointer flex-col items-center rounded-xl p-1.5 hover:bg-accent"
            >
              <span className="text-2xl">{s.art}</span>
              <span className="text-[0.6rem] text-neutral-500">{s.caption}</span>
            </button>
          ))}
        </div>
      )}
      {panel === "poll" && onPoll && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const problem = await onPoll(new FormData(e.currentTarget));
            if (problem) setError(problem);
            else {
              setError(null);
              setPanel(null);
            }
          }}
          className="mb-2 space-y-2 rounded-2xl border bg-popover p-3 shadow-xl"
        >
          <input name="question" required maxLength={180} placeholder="Ask a question" aria-label="Poll question" className="w-full rounded-lg border border-input bg-card px-3 py-1.5 text-sm" />
          <textarea name="options" required rows={3} placeholder={"One choice per line"} aria-label="Poll choices" className="w-full rounded-lg border border-input bg-card px-3 py-1.5 text-sm" />
          <div className="flex items-center justify-between gap-2 text-sm">
            <label className="flex items-center gap-1.5">
              <input type="checkbox" name="multiple" className="size-4 accent-[#c4531a]" /> Allow several choices
            </label>
            <button type="submit" className="cursor-pointer rounded-full bg-primary px-4 py-1.5 font-medium text-primary-foreground">Post poll</button>
          </div>
        </form>
      )}
      <div className="rounded-2xl border border-input bg-card focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/25">
        <textarea
          ref={box}
          value={draft}
          onChange={(e) => change(e.target.value, e.target.selectionStart)}
          onPaste={(e) => {
            const pasted = e.clipboardData.files[0];
            if (pasted) {
              e.preventDefault();
              choose(pasted);
            }
          }}
          onKeyDown={(e) => {
            if (suggestions.length > 0) {
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                setHighlight((h) => (h + (e.key === "ArrowDown" ? 1 : suggestions.length - 1)) % suggestions.length);
                return;
              }
              if (e.key === "Enter" || e.key === "Tab") {
                e.preventDefault();
                mention(suggestions[highlight].name);
                return;
              }
              if (e.key === "Escape") {
                setQuery(null);
                return;
              }
            }
            // Enter sends; Shift+Enter adds a line. Ignore Enter while an input method is composing.
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void submit();
            }
          }}
          rows={1}
          maxLength={MAX_MESSAGE_LENGTH}
          placeholder={placeholder}
          aria-label={placeholder}
          className="field-sizing-content block max-h-40 min-h-10 w-full resize-none bg-transparent px-4 pt-2.5 text-sm outline-none"
        />
        {file && (
          <p className="mx-3 mt-1 flex w-fit items-center gap-2 rounded-lg bg-muted px-2 py-1 text-xs">
            <Paperclip className="size-3" /> <span className="max-w-52 truncate">{file.name}</span>
            <button type="button" aria-label="Remove file" onClick={() => choose(null)} className="cursor-pointer">
              <X className="size-3" />
            </button>
          </p>
        )}
        <div className="flex items-center gap-1 px-2 pb-2">
          <input ref={picker} type="file" hidden accept="image/png,image/jpeg,image/gif,image/webp,video/mp4,video/webm,video/quicktime,.pdf,.docx,.xlsx,.pptx" onChange={(e) => choose(e.target.files?.[0] ?? null)} />
          <button type="button" aria-label="Attach a file" title="Attach a file" onClick={() => picker.current?.click()} className="grid size-8 cursor-pointer place-items-center rounded-full text-neutral-500 hover:bg-muted">
            <Paperclip className="size-4" />
          </button>
          <button
            type="button"
            aria-label="Mention someone"
            title="Mention someone"
            onClick={() => {
              const value = draft && !draft.endsWith(" ") ? `${draft} @` : `${draft}@`;
              change(value, value.length);
              box.current?.focus();
            }}
            className="grid size-8 cursor-pointer place-items-center rounded-full text-neutral-500 hover:bg-muted"
          >
            <AtSign className="size-4" />
          </button>
          <button type="button" aria-label="Stickers" title="Stickers" onClick={() => setPanel(panel === "stickers" ? null : "stickers")} className="grid size-8 cursor-pointer place-items-center rounded-full text-neutral-500 hover:bg-muted">
            <Sticker className="size-4" />
          </button>
          {onPoll && (
            <button type="button" aria-label="Create a poll" title="Poll" onClick={() => setPanel(panel === "poll" ? null : "poll")} className="grid size-8 cursor-pointer place-items-center rounded-full text-neutral-500 hover:bg-muted">
              <BarChart3 className="size-4" />
            </button>
          )}
          <span className="ml-1 hidden text-[0.7rem] text-neutral-400 sm:inline">*bold* _italic_ ~strike~ `code`</span>
          <button
            type="button"
            aria-label="Send"
            disabled={sending || (!draft.trim() && !file)}
            onClick={() => void submit()}
            className="ml-auto grid size-8 cursor-pointer place-items-center rounded-full bg-primary text-primary-foreground disabled:cursor-default disabled:opacity-40"
          >
            <SendHorizontal className="size-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
