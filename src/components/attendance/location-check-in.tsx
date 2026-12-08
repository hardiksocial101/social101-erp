"use client";

import { useActionState, useState, useTransition } from "react";
import { MapPin } from "lucide-react";
import { checkIn } from "@/app/actions/attendance";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Fix = { lat: number; lng: number; accuracy: number };

const distanceText = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${m} m`);

function locate(): Promise<Fix> {
  return new Promise((resolve, reject) => {
    if (!("geolocation" in navigator)) return reject(new Error("This browser can't share its location. Use Chrome or Safari, or the app on your phone."));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }),
      (e) =>
        reject(
          new Error(
            e.code === e.PERMISSION_DENIED
              ? "Location is blocked for this site. Allow location for app.social101.in in your browser (the icon beside the address), then try again."
              : "Couldn't find your location. Check that location is on for this device and try again."
          )
        ),
      { enableHighAccuracy: true, timeout: 20_000, maximumAge: 0 }
    );
  });
}

/** Check in, sharing this device's location when the company asks for it. */
export function LocationCheckIn({ needLocation, label = "Check in" }: { needLocation: boolean; label?: string }) {
  const [state, action, pending] = useActionState(checkIn, undefined);
  const [, startTransition] = useTransition();
  const [fix, setFix] = useState<Fix | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [finding, setFinding] = useState(false);

  function send(position: Fix | null, reason?: string) {
    const data = new FormData();
    if (position) {
      data.set("lat", String(position.lat));
      data.set("lng", String(position.lng));
      data.set("accuracy", String(position.accuracy));
    }
    if (reason) data.set("reason", reason);
    startTransition(() => action(data));
  }

  async function start() {
    setProblem(null);
    if (!needLocation) return send(null);
    setFinding(true);
    try {
      const position = await locate();
      setFix(position);
      send(position);
    } catch (e) {
      setProblem((e as Error).message);
    } finally {
      setFinding(false);
    }
  }

  const busy = finding || pending;
  if (state?.away && fix) {
    return (
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          send(fix, String(new FormData(e.currentTarget).get("reason") ?? ""));
        }}
      >
        <p className="text-sm text-neutral-700">
          You&apos;re about {distanceText(state.away.distance)} from the office. If you&apos;re working somewhere else today, say where and why. HR will see it.
        </p>
        <div className="space-y-1.5">
          <Label htmlFor="away-reason">Where are you working?</Label>
          <Input id="away-reason" name="reason" required maxLength={180} placeholder="e.g. Shoot at Bloom Skincare, Adajan" />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={busy}>{pending ? "Checking in…" : "Check in from here"}</Button>
          <Button type="button" variant="outline" disabled={busy} onClick={start}>
            Try my location again
          </Button>
        </div>
        {state?.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
      </form>
    );
  }

  return (
    <div className="space-y-2">
      <Button type="button" onClick={start} disabled={busy}>
        {needLocation && <MapPin aria-hidden />}
        {finding ? "Finding your location…" : pending ? "Checking in…" : label}
      </Button>
      {needLocation && !problem && !state?.error && <p className="text-xs text-neutral-500">Your browser will ask to share your location. It is saved once, with today&apos;s in-time.</p>}
      {(problem || state?.error) && <p role="alert" className="text-sm text-destructive">{problem ?? state?.error}</p>}
    </div>
  );
}
