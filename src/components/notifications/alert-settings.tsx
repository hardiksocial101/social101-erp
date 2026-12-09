"use client";

import { useEffect, useState } from "react";
import { BellRing, Volume2, VolumeX } from "lucide-react";
import { playChime, setSound, soundOn } from "@/components/notifications/alert-prefs";
import { Button } from "@/components/ui/button";

type Permission = NotificationPermission | "unsupported";

/** This device's alert choices: desktop pop-ups (through the browser) and the sound. */
export function AlertSettings() {
  const [permission, setPermission] = useState<Permission>("default");
  const [sound, setSoundState] = useState(true);

  useEffect(() => {
    // Read once on arrival: both live in the browser, which the server can't see.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPermission("Notification" in window ? Notification.permission : "unsupported");
    setSoundState(soundOn());
  }, []);

  async function enable() {
    setPermission(await Notification.requestPermission());
  }

  return (
    <div className="space-y-3 rounded-2xl border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 text-sm font-semibold">
            <BellRing className="size-4" aria-hidden /> Alerts on this device
          </p>
          <p className="text-xs text-neutral-500">New notifications pop up on screen with a sound while the app is open, even in another tab.</p>
        </div>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            playChime(true);
            if (permission === "granted") new Notification("Test alert", { body: "Alerts are working on this device." });
          }}
        >
          Test alert
        </Button>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant={sound ? "default" : "outline"}
          onClick={() => {
            setSound(!sound);
            setSoundState(!sound);
          }}
        >
          {sound ? <Volume2 aria-hidden /> : <VolumeX aria-hidden />} Sound {sound ? "on" : "off"}
        </Button>
        {permission === "default" && (
          <Button type="button" onClick={enable}>
            Allow desktop pop-ups
          </Button>
        )}
        {permission === "granted" && <span className="self-center text-sm text-success">Desktop pop-ups are on</span>}
        {permission === "denied" && <span className="self-center text-sm text-neutral-500">Desktop pop-ups are blocked. Allow notifications for this site in your browser settings.</span>}
        {permission === "unsupported" && <span className="self-center text-sm text-neutral-500">This browser can&apos;t show desktop pop-ups.</span>}
      </div>
    </div>
  );
}
