"use client";

import { useSyncExternalStore } from "react";
import type { ChatChannel } from "@/lib/chat-types";

// One shared poller, however many parts of the page show unread counts.
let channels: ChatChannel[] | null = null;
let notifications = 0;
let timer: ReturnType<typeof setTimeout> | null = null;
let cursor = 0; // server time of the last poll; alerts newer than this are "fresh"
const listeners = new Set<() => void>();

export type FreshNotice = { id: string; type: string; title: string; body: string | null; link: string | null; createdAt: string };
const freshListeners = new Set<(items: FreshNotice[]) => void>();
/** Called with alerts that arrived since the last poll. */
export function onFreshNotifications(listener: (items: FreshNotice[]) => void) {
  freshListeners.add(listener);
  return () => void freshListeners.delete(listener);
}

export async function refreshChatOverview() {
  try {
    const hidden = document.visibilityState !== "visible";
    const res = await fetch(`/api/chat/overview?since=${cursor}${hidden ? "&hidden=1" : ""}`, { cache: "no-store" });
    // The sign-in has ended (idle, signed out elsewhere, or reset): clear the screen.
    // A full load on purpose: it also drops whatever the screen was holding.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    if (res.status === 401) window.location.assign("/session-ended");
    if (!res.ok) return;
    const data = await res.json();
    ({ channels, notifications } = data);
    cursor = data.now ?? cursor;
    listeners.forEach((l) => l());
    if (data.fresh?.length) freshListeners.forEach((l) => l(data.fresh));
  } catch {
    // Offline or restarting: keep what we have and try again on the next tick.
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!timer) {
    // Every 6 seconds in view, every 20 in the background, so alerts still come through.
    const tick = async () => {
      await refreshChatOverview();
      timer = setTimeout(tick, document.visibilityState === "visible" ? 6000 : 20_000);
    };
    timer = setTimeout(tick, 0);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer) {
      clearTimeout(timer);
      timer = null;
      cursor = 0;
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
