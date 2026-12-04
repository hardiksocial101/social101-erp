"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bot, Hash, Lock, Plus, Search } from "lucide-react";
import { useChatOverview } from "@/components/chat/overview-store";
import type { ChatChannel } from "@/lib/chat-types";
import { cn } from "@/lib/utils";

export function ChannelList({ initial }: { initial: ChatChannel[] }) {
  const channels = useChatOverview() ?? initial;
  const pathname = usePathname();
  const byName = (a: ChatChannel, b: ChatChannel) => a.name.localeCompare(b.name);
  const groups = [
    { title: "Channels", items: channels.filter((c) => c.kind !== "DIRECT").sort(byName) },
    { title: "Direct messages", items: channels.filter((c) => c.kind === "DIRECT") },
  ];

  return (
    <aside
      className={cn(
        "w-full shrink-0 flex-col overflow-y-auto bg-[#241810] p-3 text-sidebar-foreground md:flex md:w-60",
        // On phones, an open conversation takes the whole screen.
        pathname === "/chat" ? "flex" : "hidden"
      )}
    >
      <div className="mb-3 flex items-center justify-between px-2">
        <h1 className="text-lg font-bold tracking-tight text-sidebar-accent-foreground">Social101</h1>
        <Link href="/chat/new" aria-label="Start a conversation" className="grid size-8 place-items-center rounded-full bg-primary text-primary-foreground hover:bg-[#ac4713]">
          <Plus className="size-4" />
        </Link>
      </div>
      <Link
        href="/chat/assistant"
        aria-current={pathname === "/chat/assistant" ? "page" : undefined}
        className={cn("mb-2 flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold", pathname === "/chat/assistant" ? "bg-primary text-primary-foreground" : "bg-sidebar-accent text-sidebar-accent-foreground hover:bg-primary/40")}
      >
        <Bot className="size-4" /> Social101 assistant
      </Link>
      <Link href="/chat/search" className="mb-3 flex items-center gap-2 rounded-lg border border-sidebar-border px-3 py-1.5 text-sm hover:bg-sidebar-accent">
        <Search className="size-4" /> Search messages
      </Link>
      {groups.map((group) => (
        <div key={group.title} className="mb-4">
          <p className="px-2 pb-1 text-[0.65rem] font-semibold tracking-[0.18em] uppercase opacity-60">{group.title}</p>
          {group.items.length === 0 && <p className="px-2 text-xs opacity-60">None yet.</p>}
          {group.items.map((c) => {
            const active = pathname === `/chat/${c.id}`;
            return (
              <Link
                key={c.id}
                href={`/chat/${c.id}`}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm transition-colors",
                  active ? "bg-primary text-primary-foreground" : "hover:bg-sidebar-accent",
                  c.unread > 0 && !active && "font-bold text-white"
                )}
              >
                {c.kind === "PUBLIC" && <Hash className="size-4 shrink-0 opacity-70" />}
                {c.kind === "PRIVATE" && <Lock className="size-4 shrink-0 opacity-70" />}
                {c.kind === "DIRECT" && (
                  <span
                    title={c.online ? "Online" : "Away"}
                    className={cn("mx-1 size-2 shrink-0 rounded-full", c.online ? "bg-[#5fbf7a]" : "border border-current opacity-60")}
                  />
                )}
                <span className="truncate">{c.name}</span>
                {c.unread > 0 && !active && (
                  <span className="ml-auto min-w-5 rounded-full bg-[#ef611b] px-1.5 text-center text-[0.65rem] leading-5 font-bold text-white">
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
