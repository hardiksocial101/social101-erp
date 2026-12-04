"use client";

import { useActionState } from "react";
import { saveEvent } from "@/app/actions/calendar";
import { selectClass } from "@/components/agency/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { bound } from "@/lib/bound-action";

type Values = { title: string; kind: string; startsAt: string; endsAt: string; location: string; meetUrl: string; agenda: string; isPrivate: boolean; ownerId: string; attendees: string[] };

export function EventForm({ eventId, values, people, chooseOwner }: { eventId: string | null; values: Values; people: { id: string; label: string }[]; chooseOwner: boolean }) {
  const [state, action, pending] = useActionState(bound(saveEvent, eventId), undefined);
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-2 sm:col-span-2"><Label htmlFor="title">Title</Label><Input id="title" name="title" required defaultValue={values.title} /></div>
        <div className="space-y-2"><Label htmlFor="startsAt">Starts (India time)</Label><Input id="startsAt" name="startsAt" type="datetime-local" required defaultValue={values.startsAt} /></div>
        <div className="space-y-2"><Label htmlFor="endsAt">Ends</Label><Input id="endsAt" name="endsAt" type="datetime-local" required defaultValue={values.endsAt} /></div>
        <div className="space-y-2">
          <Label htmlFor="kind">Type</Label>
          <select id="kind" name="kind" defaultValue={values.kind} className={selectClass}><option value="MEETING">Meeting</option><option value="WORK">Work block</option><option value="PERSONAL">Personal</option></select>
        </div>
        {chooseOwner && !eventId && (
          <div className="space-y-2">
            <Label htmlFor="ownerId">On whose calendar</Label>
            <select id="ownerId" name="ownerId" defaultValue={values.ownerId} className={selectClass}>{people.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select>
          </div>
        )}
        <div className="space-y-2"><Label htmlFor="location">Location</Label><Input id="location" name="location" defaultValue={values.location} /></div>
        <div className="space-y-2"><Label htmlFor="meetUrl">Google Meet link</Label><Input id="meetUrl" name="meetUrl" defaultValue={values.meetUrl} placeholder="https://meet.google.com/…" /></div>
        <div className="space-y-2 sm:col-span-2"><Label htmlFor="agenda">Agenda</Label><Textarea id="agenda" name="agenda" rows={3} defaultValue={values.agenda} /></div>
      </div>
      <fieldset className="grid max-h-40 gap-1 overflow-y-auto rounded-xl border p-3 sm:grid-cols-2">
        <legend className="px-1 text-xs font-semibold">Invite</legend>
        {people.map((p) => (
          <label key={p.id} className="flex items-center gap-2 text-sm"><input type="checkbox" name="attendees" value={p.id} defaultChecked={values.attendees.includes(p.id)} className="size-4 accent-[#c4531a]" />{p.label}</label>
        ))}
      </fieldset>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="isPrivate" defaultChecked={values.isPrivate} className="size-4 accent-[#c4531a]" />Private: only the owner and invitees see it</label>
      {state?.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
      {state?.ok && <p role="status" className="text-sm text-success">Saved.</p>}
      <Button type="submit" disabled={pending}>{pending ? "Saving…" : eventId ? "Save changes" : "Create event"}</Button>
    </form>
  );
}
