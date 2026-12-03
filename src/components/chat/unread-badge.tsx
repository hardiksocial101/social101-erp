"use client";

import { useChatOverview } from "@/components/chat/overview-store";

export function ChatUnreadBadge() {
  const total = useChatOverview()?.reduce((sum, c) => sum + c.unread, 0) ?? 0;
  if (total === 0) return null;
  return (
    <span aria-label={`${total} unread`} className="ml-auto min-w-5 rounded-full bg-[#ef611b] px-1.5 text-center text-[0.65rem] leading-5 font-bold text-white">
      {total > 99 ? "99+" : total}
    </span>
  );
}
