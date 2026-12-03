"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Hash, Lock, Plus } from "lucide-react";
import { useChatOverview } from "@/components/chat/overview-store";
import type { ChatChannel } from "@/lib/chat-types";
import { cn } from "@/lib/utils";

export function ChannelList({ initial }: { initial: ChatChannel[] }) {
  const channels = useChatOverview() ?? initial;
  const pathname = usePathname();
  const groups = [
    { title: "Channels", items: channels.filter((c) => c.kind !== "DIRECT") },
    { title: "Direct messages", items: channels.filter((c) => c.kind === "DIRECT") },
  ];

  return (
    <aside
      className={cn(
        "w-full shrink-0 flex-col overflow-y-auto rounded-2xl border bg-card p-3 md:flex md:w-64",
        // On phones, an open conversation takes the whole screen.
        pathname === "/chat" ? "flex" : "hidden"
      )}
    >
      <div className="mb-3 flex items-center justify-between px-2">
        <h1 className="text-lg font-bold tracking-tight">Chat</h1>
        <Link href="/chat/new" aria-label="Start a conversation" className="grid size-8 place-items-center rounded-full bg-primary text-primary-foreground hover:bg-[#ac4713]">
          <Plus className="size-4" />
        </Link>
      </div>
      {groups.map((group) => (
        <div key={group.title} className="mb-4">
          <p className="px-2 pb-1 text-[0.65rem] font-semibold tracking-[0.18em] text-neutral-400 uppercase">{group.title}</p>
          {group.items.length === 0 && <p className="px-2 text-xs text-neutral-500">None yet.</p>}
          {group.items.map((c) => {
            const active = pathname === `/chat/${c.id}`;
            return (
              <Link
                key={c.id}
                href={`/chat/${c.id}`}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-2 rounded-xl px-2 py-2 text-sm transition-colors",
                  active ? "bg-accent font-semibold text-accent-foreground" : "hover:bg-muted",
                  c.unread > 0 && "font-semibold"
                )}
              >
                {c.kind === "PUBLIC" && <Hash className="size-4 shrink-0 text-neutral-400" />}
                {c.kind === "PRIVATE" && <Lock className="size-4 shrink-0 text-neutral-400" />}
                {c.kind === "DIRECT" && (
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-secondary text-[0.65rem] font-bold">
                    {c.name.charAt(0)}
                  </span>
                )}
                <span className="truncate">{c.name}</span>
                {c.unread > 0 && !active && (
                  <span className="ml-auto min-w-5 rounded-full bg-primary px-1.5 text-center text-[0.65rem] leading-5 font-bold text-primary-foreground">
                    {c.unread > 99 ? "99+" : c.unread}
                  </span>
                )}
              </Link>
            );
          })}
        </div>
      ))}
    </aside>
  );
}
