"use client";

import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Pin, X } from "lucide-react";
import { closePoll, createPoll, deleteMessage, editMessage, markRead, sendMessage, togglePin, toggleReaction, votePoll } from "@/app/actions/chat";
import { Composer } from "@/components/chat/composer";
import { MessageRow, type MessageHandlers } from "@/components/chat/message-row";
import { refreshChatOverview } from "@/components/chat/overview-store";
import type { ChatFeed, ChatMessageView, ChatPerson } from "@/lib/chat-types";

const POLL_MS = 3000;

function merge(current: ChatMessageView[], incoming: ChatMessageView[]) {
  if (incoming.length === 0) return current;
  const byId = new Map(current.map((m) => [m.id, m]));
  let changed = false;
  for (const m of incoming) {
    const old = byId.get(m.id);
    if (!old || old.updatedAt < m.updatedAt) {
      byId.set(m.id, m);
      changed = true;
    }
  }
  return changed ? [...byId.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt)) : current;
}

const dayOf = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

const follows = (previous: ChatMessageView | undefined, m: ChatMessageView) =>
  Boolean(previous && previous.authorId === m.authorId && !m.pinned && dayOf(previous.createdAt) === dayOf(m.createdAt) && Date.parse(m.createdAt) - Date.parse(previous.createdAt) < 5 * 60_000);

/** Keeps a list scrolled to the newest message unless the reader has scrolled up. */
function useStickToBottom(ref: React.RefObject<HTMLDivElement | null>, count: number) {
  const atBottom = useRef(true);
  useLayoutEffect(() => {
    const el = ref.current;
    if (el && atBottom.current) el.scrollTop = el.scrollHeight;
  }, [ref, count]);
  return {
    onScroll: (e: React.UIEvent<HTMLDivElement>) => {
      const el = e.currentTarget;
      atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    },
    follow: () => {
      atBottom.current = true;
    },
  };
}

export function Conversation({
  channelId,
  me,
  isAdmin,
  people,
  title,
  initial,
}: {
  channelId: string;
  me: string;
  isAdmin: boolean;
  people: ChatPerson[]; // who can be mentioned here
  title: string;
  initial: ChatMessageView[];
}) {
  const router = useRouter();
  const [messages, setMessages] = useState(initial);
  const [typing, setTyping] = useState<string[]>([]);
  const [online, setOnline] = useState<string[]>([]);
  const [threadId, setThreadId] = useState<string | null>(null);
  const [showPins, setShowPins] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cursor = useRef(initial.reduce((max, m) => (m.updatedAt > max ? m.updatedAt : max), ""));

  const roots = messages.filter((m) => !m.parentId);
  const thread = roots.find((m) => m.id === threadId) ?? null;
  const repliesOf = (id: string) => messages.filter((m) => m.parentId === id && !m.deleted);
  const pins = messages.filter((m) => m.pinned);
  const names = people.map((p) => p.name);
  const mainList = useRef<HTMLDivElement>(null);
  const threadList = useRef<HTMLDivElement>(null);
  const { onScroll: onMainScroll, follow: followMain } = useStickToBottom(mainList, roots.length);
  const { onScroll: onThreadScroll, follow: followThread } = useStickToBottom(threadList, thread ? repliesOf(thread.id).length : 0);

  const receive = useCallback((incoming: ChatMessageView[]) => setMessages((current) => merge(current, incoming)), []);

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
            const feed = (await res.json()) as ChatFeed;
            const unseen = feed.messages.filter((m) => !seen.has(m.id));
            unseen.forEach((m) => seen.add(m.id));
            // Only polled results move the cursor, so nothing posted just before our own message is skipped.
            for (const m of feed.messages) if (m.updatedAt > cursor.current) cursor.current = m.updatedAt;
            receive(feed.messages);
            setTyping(feed.typing);
            setOnline(feed.online);
            if (unseen.some((m) => m.authorId !== me)) await markRead(channelId);
          }
        } catch {
          // A dropped connection is retried on the next tick.
        }
      }
      if (!stopped) timer = setTimeout(poll, POLL_MS);
    }

    timer = setTimeout(poll, 500);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [channelId, me, initial, receive, router]);

  async function apply(action: Promise<{ error?: string; message?: ChatMessageView }>) {
    try {
      const result = await action;
      setError(result.error ?? null);
      if (result.message) receive([result.message]);
      return !result.error;
    } catch {
      setError("That didn't go through. Check your connection and try again.");
      return false;
    }
  }

  const handlers: MessageHandlers = {
    react: (id, emoji) => void apply(toggleReaction(id, emoji)),
    pin: (id) => void apply(togglePin(id)),
    edit: (id, body) => apply(editMessage(id, body)),
    vote: (id, option) => void apply(votePoll(id, option)),
    closePoll: (id) => void apply(closePoll(id)),
    remove: (id) => {
      if (window.confirm("Delete this message for everyone?")) void apply(deleteMessage(id));
    },
  };

  const send = (parentId: string | null) => async (body: string, file: File | null) => {
    const form = new FormData();
    form.set("body", body);
    if (parentId) form.set("parentId", parentId);
    if (file) form.set("file", file);
    try {
      const result = await sendMessage(channelId, form);
      if (result.error) return result.error;
      if (parentId) followThread();
      else followMain();
      if (result.message) receive([result.message]);
      return null;
    } catch {
      return "Couldn't send. Check your connection and try again.";
    }
  };

  const row = (m: ChatMessageView, previous: ChatMessageView | undefined, inChannel: boolean) => (
    <MessageRow
      message={m}
      me={me}
      isAdmin={isAdmin}
      names={names}
      grouped={follows(previous, m)}
      online={online.includes(m.authorId)}
      replies={inChannel ? repliesOf(m.id) : undefined}
      onReply={inChannel ? () => setThreadId(m.id) : undefined}
      handlers={handlers}
    />
  );

  // Deleted messages only stay visible if a thread hangs off them.
  const visible = roots.filter((m) => !m.deleted || repliesOf(m.id).length > 0);

  return (
    <div className="flex min-h-0 flex-1">
      <div className={`min-w-0 flex-1 flex-col ${thread ? "hidden xl:flex" : "flex"}`}>
        {pins.length > 0 && (
          <div className="border-b px-4 py-1.5 text-xs">
            <button type="button" onClick={() => setShowPins(!showPins)} className="flex cursor-pointer items-center gap-1.5 font-semibold text-primary">
              <Pin className="size-3" /> {pins.length} pinned
            </button>
            {showPins && (
              <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto">
                {pins.map((p) => (
                  <li key={p.id} className="truncate">
                    <button type="button" className="cursor-pointer hover:underline" onClick={() => { setThreadId(p.parentId ?? p.id); setShowPins(false); }}>
                      <strong>{p.authorName}:</strong> {p.body || p.files[0]?.name}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        <div ref={mainList} onScroll={onMainScroll} className="min-h-0 flex-1 overflow-y-auto py-3" aria-live="polite">
          {visible.length === 0 && <p className="py-10 text-center text-sm text-neutral-500">No messages yet. Say hello.</p>}
          {visible.map((m, i) => (
            <Fragment key={m.id}>
              {(i === 0 || dayOf(visible[i - 1].createdAt) !== dayOf(m.createdAt)) && (
                <div className="sticky top-0 z-[5] my-2 flex items-center gap-3 px-4 text-xs">
                  <span className="h-px flex-1 bg-border" />
                  <span className="rounded-full border bg-card px-3 py-0.5 font-semibold">{dayOf(m.createdAt)}</span>
                  <span className="h-px flex-1 bg-border" />
                </div>
              )}
              {row(m, visible[i - 1], true)}
            </Fragment>
          ))}
        </div>
        <p className="h-5 px-5 text-xs text-neutral-500" aria-live="polite">
          {typing.length > 0 && `${typing.join(", ")} ${typing.length === 1 ? "is" : "are"} typing…`}
        </p>
        {error && <p role="alert" className="px-4 text-sm text-destructive">{error}</p>}
        <Composer
          channelId={channelId}
          people={people}
          placeholder={`Message ${title}`}
          onSend={send(null)}
          onPoll={async (form) => {
            const result = await createPoll(channelId, form);
            if (result.error) return result.error;
            followMain();
            if (result.message) receive([result.message]);
            return null;
          }}
        />
      </div>

      {thread && (
        <aside className="flex w-full min-w-0 flex-col xl:w-96 xl:shrink-0 xl:border-l">
          <div className="flex items-center justify-between border-b px-4 py-2">
            <h3 className="text-sm font-bold">Thread</h3>
            <button type="button" aria-label="Close thread" onClick={() => setThreadId(null)} className="grid size-7 cursor-pointer place-items-center rounded-full hover:bg-muted">
              <X className="size-4" />
            </button>
          </div>
          <div ref={threadList} onScroll={onThreadScroll} className="min-h-0 flex-1 overflow-y-auto py-3">
            {row(thread, undefined, false)}
            <div className="my-2 flex items-center gap-3 px-4 text-xs text-neutral-500">
              {repliesOf(thread.id).length} {repliesOf(thread.id).length === 1 ? "reply" : "replies"} <span className="h-px flex-1 bg-border" />
            </div>
            {repliesOf(thread.id).map((m, i, list) => (
              <Fragment key={m.id}>{row(m, list[i - 1], false)}</Fragment>
            ))}
          </div>
          <Composer key={thread.id} channelId={channelId} people={people} placeholder="Reply…" onSend={send(thread.id)} />
        </aside>
      )}
    </div>
  );
}
