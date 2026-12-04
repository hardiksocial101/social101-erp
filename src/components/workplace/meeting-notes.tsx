"use client";

import { useActionState } from "react";
import { createFollowUps, generateNotes } from "@/app/actions/calendar";
import { selectClass } from "@/components/agency/ui";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { bound } from "@/lib/bound-action";

export function MeetingNotes({ eventId, summary, hasTranscript, ai, clients }: { eventId: string; summary: string | null; hasTranscript: boolean; ai: boolean; clients: { id: string; label: string }[] }) {
  const [made, write, writing] = useActionState(bound(generateNotes, eventId), undefined);
  const [tasked, createTasks, creating] = useActionState(bound(createFollowUps, eventId), undefined);
  const items = summary?.split("\nAction items\n")[1]?.split("\n").filter((l) => l.startsWith("- ")).map((l) => l.slice(2)) ?? [];

  return (
    <div className="space-y-4">
      {summary ? <p className="text-sm break-words whitespace-pre-wrap">{summary}</p> : <p className="text-sm text-neutral-500">No notes yet.</p>}
      {ai ? (
        <form action={write} className="space-y-2">
          <Button type="submit" size="sm" disabled={writing || !hasTranscript}>{writing ? "Writing notes… this can take a minute" : summary ? "Rewrite notes with AI" : "Write notes with AI"}</Button>
          {!hasTranscript && <p className="text-xs text-neutral-500">Add the transcript below first. In Google Meet, turn on “Transcripts”, then download the document as text.</p>}
          {made?.error && <p role="alert" className="text-sm text-destructive">{made.error}</p>}
        </form>
      ) : (
        <p className="text-xs text-neutral-500">AI notes switch on once an admin adds the AI key. You can still write notes by hand below.</p>
      )}
      {items.length > 0 && clients.length > 0 && (
        <form action={createTasks} className="space-y-2 rounded-xl border p-3">
          <p className="text-sm font-semibold">Turn action items into tasks</p>
          {items.map((item) => (
            <label key={item} className="flex items-start gap-2 text-sm"><input type="checkbox" name="item" value={item} defaultChecked className="mt-0.5 size-4 accent-[#c4531a]" />{item}</label>
          ))}
          <div className="flex flex-wrap gap-2">
            <select name="clientId" aria-label="Client" className={cn(selectClass, "w-56")}>{clients.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select>
            <Button type="submit" size="sm" variant="outline" disabled={creating}>{creating ? "Creating…" : "Create tasks"}</Button>
          </div>
          {tasked?.error && <p role="alert" className="text-sm text-destructive">{tasked.error}</p>}
          {tasked?.ok && <p role="status" className="text-sm text-success">{tasked.message}</p>}
        </form>
      )}
    </div>
  );
}
