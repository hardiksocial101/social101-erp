"use client";

import type { ChatPollView } from "@/lib/chat-types";
import { cn } from "@/lib/utils";

export function PollCard({ poll, me, canClose, onVote, onClose }: { poll: ChatPollView; me: string; canClose: boolean; onVote: (option: number) => void; onClose: () => void }) {
  const total = poll.options.reduce((t, o) => t + o.voterIds.length, 0);
  return (
    <div className="my-1 max-w-md space-y-2 rounded-2xl border bg-card p-3">
      <p className="text-sm font-bold break-words">{poll.question}</p>
      <p className="text-xs text-neutral-500">
        {poll.closed ? "Closed" : poll.multiple ? "Pick any" : "Pick one"} · {total} {total === 1 ? "vote" : "votes"}
      </p>
      {poll.options.map((o, i) => {
        const mine = o.voterIds.includes(me);
        const pct = total ? Math.round((o.voterIds.length / total) * 100) : 0;
        return (
          <button
            key={i}
            type="button"
            disabled={poll.closed}
            aria-pressed={mine}
            title={o.voters.join(", ")}
            onClick={() => onVote(i)}
            className={cn("relative block w-full overflow-hidden rounded-xl border px-3 py-1.5 text-left text-sm", !poll.closed && "cursor-pointer hover:border-primary", mine && "border-primary font-semibold")}
          >
            <span aria-hidden className="absolute inset-y-0 left-0 bg-accent" style={{ width: `${pct}%` }} />
            <span className="relative flex justify-between gap-3">
              <span className="break-words">{o.text}</span>
              <span className="tabular-nums">{pct}%</span>
            </span>
          </button>
        );
      })}
      {!poll.closed && canClose && (
        <button type="button" onClick={onClose} className="cursor-pointer text-xs font-semibold text-primary">Close poll</button>
      )}
    </div>
  );
}
