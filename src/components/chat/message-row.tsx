"use client";

import { FileLink } from "@/components/viewer/file-link";
import { useState } from "react";
import { FileText, MessageSquare, Pencil, Pin, SmilePlus, Trash2 } from "lucide-react";
import { MessageText } from "@/components/chat/message-text";
import { PollCard } from "@/components/chat/poll-card";
import { REACTIONS, stickerOf, type ChatMessageView } from "@/lib/chat-types";
import { formatTime } from "@/lib/date";
import { cn } from "@/lib/utils";

export type MessageHandlers = {
  react: (id: string, emoji: string) => void;
  pin: (id: string) => void;
  edit: (id: string, body: string) => Promise<boolean>;
  remove: (id: string) => void;
  vote: (id: string, option: number) => void;
  closePoll: (id: string) => void;
};

const tool = "grid size-7 cursor-pointer place-items-center rounded-lg text-neutral-500 hover:bg-muted hover:text-foreground";

export function MessageRow({
  message: m,
  me,
  isAdmin,
  names,
  grouped,
  online,
  replies,
  onReply,
  handlers,
}: {
  message: ChatMessageView;
  me: string;
  isAdmin: boolean;
  names: string[];
  grouped: boolean;
  online: boolean;
  replies?: ChatMessageView[]; // given in the channel view
  onReply?: () => void;
  handlers: MessageHandlers;
}) {
  const [picking, setPicking] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);

  async function save() {
    if (editing !== null && (await handlers.edit(m.id, editing))) setEditing(null);
  }

  return (
    <div className={cn("group relative flex gap-3 px-4 py-0.5 hover:bg-muted/60", !grouped && "mt-2.5", m.pinned && "bg-accent/60")}>
      {grouped ? (
        <span className="w-9 shrink-0 pt-1 text-center text-[0.6rem] text-neutral-400 opacity-0 group-hover:opacity-100">
          {formatTime(new Date(m.createdAt)).replace(/\s?[ap]m/i, "")}
        </span>
      ) : (
        <span className={cn("relative grid size-9 shrink-0 place-items-center rounded-lg text-xs font-bold", m.authorId === me ? "bg-primary text-primary-foreground" : "bg-secondary text-secondary-foreground")}>
          {m.authorName.split(" ").slice(0, 2).map((p) => p[0]).join("")}
          {online && <span className="absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full border-2 border-card bg-success" title="Online" />}
        </span>
      )}

      <div className="min-w-0 flex-1">
        {!grouped && (
          <p className="text-sm">
            <span className="font-bold">{m.authorName}</span> <span className="text-xs text-neutral-500">{formatTime(new Date(m.createdAt))}</span>
          </p>
        )}
        {m.pinned && <p className="flex items-center gap-1 text-[0.7rem] font-semibold text-primary"><Pin className="size-3" /> Pinned</p>}

        {editing !== null ? (
          <div className="space-y-1">
            <textarea
              autoFocus
              value={editing}
              onChange={(e) => setEditing(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") setEditing(null);
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void save();
                }
              }}
              aria-label="Edit message"
              className="field-sizing-content w-full resize-none rounded-lg border border-input bg-card px-2 py-1 text-sm"
            />
            <p className="text-xs text-neutral-500">
              <button type="button" onClick={() => void save()} className="cursor-pointer font-semibold text-primary">Save</button>
              {" · "}
              <button type="button" onClick={() => setEditing(null)} className="cursor-pointer">Cancel</button>
            </p>
          </div>
        ) : m.deleted ? (
          <p className="text-sm text-neutral-400 italic">Message deleted</p>
        ) : stickerOf(m.body) ? (
          <div className="my-1 inline-flex flex-col items-center rounded-2xl border bg-accent px-5 py-3">
            <span className="text-5xl">{stickerOf(m.body)!.art}</span>
            <span className="mt-1 text-xs font-bold">{stickerOf(m.body)!.caption}</span>
          </div>
        ) : m.poll ? (
          <PollCard poll={m.poll} me={me} canClose={m.authorId === me || isAdmin} onVote={(i) => handlers.vote(m.id, i)} onClose={() => handlers.closePoll(m.id)} />
        ) : (
          m.body && (
            <div className="text-sm leading-relaxed break-words whitespace-pre-wrap">
              <MessageText text={m.body} names={names} />
              {m.edited && <span className="ml-1 text-xs text-neutral-400">(edited)</span>}
            </div>
          )
        )}

        {m.files.map((f) =>
          f.mimeType.startsWith("video/") ? (
            <video key={f.id} src={`/api/chat/files/${f.id}`} controls playsInline preload="metadata" aria-label={f.name} className="mt-1 max-h-72 w-full max-w-md rounded-xl border bg-black" />
          ) : (
            <FileLink
              key={f.id}
              href={`/api/chat/files/${f.id}`}
              mime={f.mimeType}
              name={f.name}
              className={f.mimeType.startsWith("image/") ? "mt-1 block w-fit" : "mt-1 flex w-fit max-w-full items-center gap-2 rounded-xl border bg-card px-3 py-2 text-sm hover:bg-accent"}
            >
              {f.mimeType.startsWith("image/") ? (
                // Private file behind an access check, so the Next image optimiser is not used.
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`/api/chat/files/${f.id}`} alt={f.name} className="max-h-64 max-w-full rounded-xl border" />
              ) : (
                <>
                  <FileText className="size-4 shrink-0 text-primary" />
                  <span className="truncate font-medium">{f.name}</span>
                  <span className="text-xs text-neutral-500">{Math.max(1, Math.round(f.size / 1024))} KB</span>
                </>
              )}
            </FileLink>
          )
        )}

        {m.reactions.length > 0 && (
          <div className="mt-1 flex flex-wrap gap-1">
            {m.reactions.map((r) => (
              <button
                key={r.emoji}
                type="button"
                title={r.names.join(", ")}
                aria-pressed={r.employeeIds.includes(me)}
                onClick={() => handlers.react(m.id, r.emoji)}
                className={cn("cursor-pointer rounded-full border px-2 py-0.5 text-xs", r.employeeIds.includes(me) ? "border-primary bg-accent font-semibold" : "bg-card hover:bg-muted")}
              >
                {r.emoji} {r.employeeIds.length}
              </button>
            ))}
          </div>
        )}

        {onReply && replies && replies.length > 0 && (
          <button type="button" onClick={onReply} className="mt-1 cursor-pointer text-xs font-bold text-primary hover:underline">
            {replies.length} {replies.length === 1 ? "reply" : "replies"}
            <span className="ml-2 font-normal text-neutral-500">last at {formatTime(new Date(replies[replies.length - 1].createdAt))}</span>
          </button>
        )}
      </div>

      {!m.deleted && editing === null && (
        <div className={cn("absolute -top-3 right-3 z-10 flex items-center rounded-xl border bg-popover p-0.5 shadow-sm", picking ? "flex" : "invisible group-hover:visible group-focus-within:visible")}>
          {picking ? (
            REACTIONS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                aria-label={`React ${emoji}`}
                onClick={() => {
                  handlers.react(m.id, emoji);
                  setPicking(false);
                }}
                className={tool}
              >
                {emoji}
              </button>
            ))
          ) : (
            <>
              <button type="button" aria-label="Add reaction" title="React" onClick={() => setPicking(true)} className={tool}><SmilePlus className="size-4" /></button>
              {onReply && <button type="button" aria-label="Reply in thread" title="Reply in thread" onClick={onReply} className={tool}><MessageSquare className="size-4" /></button>}
              <button type="button" aria-label={m.pinned ? "Unpin" : "Pin"} title={m.pinned ? "Unpin" : "Pin"} onClick={() => handlers.pin(m.id)} className={tool}><Pin className="size-4" /></button>
              {m.authorId === me && !m.poll && !stickerOf(m.body) && <button type="button" aria-label="Edit" title="Edit" onClick={() => setEditing(m.body)} className={tool}><Pencil className="size-4" /></button>}
              {(m.authorId === me || isAdmin) && <button type="button" aria-label="Delete" title="Delete" onClick={() => handlers.remove(m.id)} className={tool}><Trash2 className="size-4" /></button>}
            </>
          )}
        </div>
      )}
    </div>
  );
}
