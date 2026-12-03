"use client";

import { useSyncExternalStore } from "react";
import type { ChatChannel } from "@/lib/chat-types";

// One shared poller, however many parts of the page show unread counts.
let channels: ChatChannel[] | null = null;
let timer: ReturnType<typeof setInterval> | null = null;
const listeners = new Set<() => void>();

export async function refreshChatOverview() {
  try {
    const res = await fetch("/api/chat/overview", { cache: "no-store" });
    if (!res.ok) return;
    channels = (await res.json()).channels;
    listeners.forEach((l) => l());
  } catch {
    // Offline or restarting: keep what we have and try again on the next tick.
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!timer) {
    void refreshChatOverview();
    timer = setInterval(() => {
      if (document.visibilityState === "visible") void refreshChatOverview();
    }, 6000);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer) {
      clearInterval(timer);
      timer = null;
      channels = null; // so the next person to sign in on this tab starts clean
    }
  };
}

export function useChatOverview() {
  return useSyncExternalStore(
    subscribe,
    () => channels,
    () => null
  );
}
