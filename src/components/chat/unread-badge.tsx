"use client";

import { useChatOverview, useUnreadNotifications } from "@/components/chat/overview-store";

function Count({ total }: { total: number }) {
  if (total === 0) return null;
  return (
    <span aria-label={`${total} unread`} className="ml-auto min-w-5 rounded-full bg-[#ef611b] px-1.5 text-center text-[0.65rem] leading-5 font-bold text-white">
      {total > 99 ? "99+" : total}
    </span>
  );
}

export function ChatUnreadBadge() {
  return <Count total={useChatOverview()?.reduce((sum, c) => sum + c.unread, 0) ?? 0} />;
}

export function NotificationBadge() {
  return <Count total={useUnreadNotifications()} />;
}
