"use client";

import { useSyncExternalStore } from "react";
import type { ChatChannel } from "@/lib/chat-types";

// One shared poller, however many parts of the page show unread counts.
let channels: ChatChannel[] | null = null;
let notifications = 0;
let timer: ReturnType<typeof setInterval> | null = null;
const listeners = new Set<() => void>();

export async function refreshChatOverview() {
  try {
    const res = await fetch("/api/chat/overview", { cache: "no-store" });
    // The sign-in has ended (idle, signed out elsewhere, or reset): clear the screen.
    // A full load on purpose: it also drops whatever the screen was holding.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    if (res.status === 401) window.location.assign("/session-ended");
    if (!res.ok) return;
    ({ channels, notifications } = await res.json());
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
      notifications = 0;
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

export function useUnreadNotifications() {
  return useSyncExternalStore(
    subscribe,
    () => notifications,
    () => 0
  );
}
