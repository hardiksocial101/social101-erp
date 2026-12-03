"use client";

import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { SendHorizontal, Trash2 } from "lucide-react";
import { deleteMessage, markRead, sendMessage } from "@/app/actions/chat";
import { refreshChatOverview } from "@/components/chat/overview-store";
import { Button } from "@/components/ui/button";
import { MAX_MESSAGE_LENGTH, type ChatMessageView } from "@/lib/chat-types";
import { formatTime } from "@/lib/date";
import { cn } from "@/lib/utils";

const POLL_MS = 3000;

function merge(current: ChatMessageView[], incoming: ChatMessageView[]) {
  if (incoming.length === 0) return current;
  const byId = new Map(current.map((m) => [m.id, m]));
  let changed = false;
  for (const m of incoming) {
    if (byId.get(m.id)?.updatedAt !== m.updatedAt) {
      byId.set(m.id, m);
      changed = true;
    }
  }
  return changed ? [...byId.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt)) : current;
}

const dayOf = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

/** Makes web addresses clickable without ever treating a message as HTML. */
function withLinks(text: string) {
  return text.split(/(https?:\/\/[^\s<>"']+)/g).map((part, i) =>
    i % 2 === 1 ? (
      <a key={i} href={part} target="_blank" rel="noreferrer noopener" className="font-medium [overflow-wrap:anywhere] text-primary underline">
        {part}
      </a>
    ) : (
      <Fragment key={i}>{part}</Fragment>
    )
  );
}

export function Conversation({
  channelId,
  me,
  isAdmin,
  initial,
}: {
  channelId: string;
  me: string;
  isAdmin: boolean;
  initial: ChatMessageView[];
}) {
  const router = useRouter();
  const [messages, setMessages] = useState(initial);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const pinned = useRef(true); // follow new messages unless the reader has scrolled up
  const cursor = useRef(initial.reduce((max, m) => (m.updatedAt > max ? m.updatedAt : max), ""));

  const receive = useCallback((incoming: ChatMessageView[]) => {
    for (const m of incoming) if (m.updatedAt > cursor.current) cursor.current = m.updatedAt;
    setMessages((current) => merge(current, incoming));
  }, []);

  useEffect(() => {
    void markRead(channelId).then(refreshChatOverview);
  }, [channelId]);

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const seen = new Set(initial.map((m) => m.id));

    async function poll() {
      if (document.visibilityState === "visible") {
        try {
          const query = cursor.current ? `?since=${encodeURIComponent(cursor.current)}` : "";
          const res = await fetch(`/api/chat/${channelId}/messages${query}`, { cache: "no-store" });
          if (res.status === 401) router.push("/login");
          if (res.ok && !stopped) {
            const { messages: incoming } = (await res.json()) as { messages: ChatMessageView[] };
            const unseen = incoming.filter((m) => !seen.has(m.id));
            unseen.forEach((m) => seen.add(m.id));
            receive(incoming);
            if (unseen.some((m) => m.authorId !== me)) await markRead(channelId);
          }
        } catch {
          // A dropped connection is retried on the next tick.
        }
      }
      if (!stopped) timer = setTimeout(poll, POLL_MS);
    }

    timer = setTimeout(poll, POLL_MS);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [channelId, me, initial, receive, router]);

  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && pinned.current) el.scrollTop = el.scrollHeight;
  }, [messages]);

  async function submit() {
    if (sending || !draft.trim()) return;
    setSending(true);
    setError(null);
    try {
      const result = await sendMessage(channelId, draft);
      if (result.error) setError(result.error);
      else if (result.message) {
        pinned.current = true;
        setDraft("");
        // The cursor is left alone so nothing posted just before this is skipped.
        setMessages((current) => merge(current, [result.message]));
      }
    } catch {
      setError("Couldn't send. Check your connection and try again.");
    } finally {
      setSending(false);
    }
  }

  async function remove(id: string) {
    if (!window.confirm("Delete this message for everyone?")) return;
    const result = await deleteMessage(id);
    if (result?.error) setError(result.error);
    else setMessages((current) => current.map((m) => (m.id === id ? { ...m, deleted: true, body: "" } : m)));
  }

  return (
    <>
      <div
        ref={scroller}
        onScroll={(e) => {
          const el = e.currentTarget;
          pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        }}
        className="min-h-0 flex-1 overflow-y-auto px-4 py-3"
        aria-live="polite"
      >
        {messages.length === 0 && <p className="py-10 text-center text-sm text-neutral-500">No messages yet. Say hello.</p>}
        {messages.map((m, i) => {
          const previous = messages[i - 1];
          const newDay = !previous || dayOf(previous.createdAt) !== dayOf(m.createdAt);
          const grouped =
            !newDay && previous.authorId === m.authorId && Date.parse(m.createdAt) - Date.parse(previous.createdAt) < 5 * 60_000;
          return (
            <Fragment key={m.id}>
              {newDay && (
                <div className="my-4 flex items-center gap-3 text-xs text-neutral-500">
                  <span className="h-px flex-1 bg-border" />
                  {dayOf(m.createdAt)}
                  <span className="h-px flex-1 bg-border" />
                </div>
              )}
              <div className={cn("group flex gap-3 rounded-xl px-2 py-0.5 hover:bg-muted/60", !grouped && "mt-3")}>
                {grouped ? (
                  <span className="w-9 shrink-0" />
                ) : (
                  <span
                    className={cn(
                      "grid size-9 shrink-0 place-items-center rounded-full text-xs font-bold",
                      m.authorId === me ? "bg-primary text-primary-foreground" : "bg-secondary text-secondary-foreground"
                    )}
                  >
                    {m.authorName.split(" ").slice(0, 2).map((p) => p[0]).join("")}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  {!grouped && (
                    <p className="text-sm">
                      <span className="font-semibold">{m.authorName}</span>{" "}
                      <span className="text-xs text-neutral-500">{formatTime(new Date(m.createdAt))}</span>
                    </p>
                  )}
                  <p className={cn("text-sm break-words whitespace-pre-wrap", m.deleted && "text-neutral-400 italic")}>
                    {m.deleted ? "Message deleted" : withLinks(m.body)}
                  </p>
                </div>
                {!m.deleted && (m.authorId === me || isAdmin) && (
                  <button
                    type="button"
                    onClick={() => remove(m.id)}
                    aria-label="Delete message"
                    className="grid size-7 shrink-0 cursor-pointer place-items-center self-start rounded-full text-neutral-400 opacity-0 group-hover:opacity-100 hover:bg-card hover:text-destructive focus-visible:opacity-100"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                )}
              </div>
            </Fragment>
          );
        })}
      </div>

      <div className="border-t p-3">
        {error && <p role="alert" className="mb-2 text-sm text-destructive">{error}</p>}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
          className="flex items-end gap-2"
        >
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              // Enter sends; Shift+Enter adds a line. Ignore Enter while an input method is composing.
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void submit();
              }
            }}
            rows={1}
            maxLength={MAX_MESSAGE_LENGTH}
            placeholder="Write a message"
            aria-label="Message"
            className="field-sizing-content max-h-40 min-h-10 w-full resize-none rounded-2xl border border-input bg-card px-4 py-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25"
          />
          <Button type="submit" size="icon-lg" disabled={sending || !draft.trim()} aria-label="Send" className="size-10">
            <SendHorizontal />
          </Button>
        </form>
      </div>
    </>
  );
}
