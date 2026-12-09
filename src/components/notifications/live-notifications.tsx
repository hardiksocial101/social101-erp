"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { markNotificationRead } from "@/app/actions/notifications";
import { onFreshNotifications, useUnreadNotifications, type FreshNotice } from "@/components/chat/overview-store";
import { playChime } from "@/components/notifications/alert-prefs";

// Alerts that stay on screen until dismissed: things with a time attached.
const STAY = new Set(["REMINDER", "EVENT_SOON", "REMINDER_SET"]);

/** Shows each new notification on screen with a sound, and as a desktop pop-up when the tab is in the background. */
export function LiveNotifications() {
  useUnreadNotifications(); // keeps the shared poll running
  const router = useRouter();
  const seen = useRef(new Set<string>());

  useEffect(() => {
    return onFreshNotifications((items: FreshNotice[]) => {
      // A conversation's chat alert is updated in place, so each update counts as new.
      const key = (n: FreshNotice) => `${n.id}@${n.createdAt}`;
      let news = items.filter((n) => !seen.current.has(key(n)));
      news.forEach((n) => seen.current.add(key(n)));
      // No need to pop up a message from the conversation that is already open in front of them.
      const here = news.filter((n) => n.type === "CHAT" && n.link === window.location.pathname && document.visibilityState === "visible");
      here.forEach((n) => void markNotificationRead(n.id));
      news = news.filter((n) => !here.includes(n));
      if (!news.length) return;
      playChime();
      for (const n of news) {
        const open = () => {
          void markNotificationRead(n.id);
          if (n.link) router.push(n.link);
        };
        if (document.visibilityState === "hidden" && "Notification" in window && Notification.permission === "granted") {
          const popup = new Notification(n.title, { body: n.body ?? undefined, tag: n.id });
          popup.onclick = () => {
            window.focus();
            open();
            popup.close();
          };
        }
        toast(n.title, {
          id: n.id,
          description: n.body ?? undefined,
          duration: STAY.has(n.type) ? Infinity : 8000,
          closeButton: true,
          action: n.link ? { label: "Open", onClick: open } : undefined,
        });
      }
    });
  }, [router]);

  return null;
}
