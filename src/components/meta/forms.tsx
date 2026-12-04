"use client";

import { useActionState } from "react";
import { RefreshCw } from "lucide-react";
import { createMetaReport, editReportSummary, saveMetaLinks } from "@/app/actions/meta";
import { selectClass } from "@/components/agency/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { bound } from "@/lib/bound-action";

type State = { error?: string; ok?: boolean; message?: string } | undefined;

function Outcome({ state }: { state: State }) {
  if (state?.error) return <p role="alert" className="text-sm text-destructive">{state.error}</p>;
  if (state?.ok) return <p role="status" className="text-sm text-success">{state.message ?? "Saved."}</p>;
  return null;
}

/** `action` is bound by the server page, so it stays the same object here. */
export function RefreshButton({ action, label = "Refresh from Meta" }: { action: () => Promise<State>; label?: string }) {
  const [state, run, pending] = useActionState(action, undefined);
  return (
    <form action={run} className="flex flex-wrap items-center gap-3">
      <Button type="submit" variant="outline" disabled={pending}>
        <RefreshCw className={pending ? "animate-spin" : ""} /> {pending ? "Fetching…" : label}
      </Button>
      <Outcome state={state} />
    </form>
  );
}

export function LinkForm({ rows, clients }: { rows: { key: string; name: string; kind: string; detail: string; clientId: string }[]; clients: { id: string; label: string }[] }) {
  const [state, action, pending] = useActionState(saveMetaLinks, undefined);
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="space-y-4">
      <ul className="divide-y rounded-2xl border bg-card">
        {rows.map((r) => (
          <li key={r.key} className="flex flex-wrap items-center justify-between gap-3 p-3 text-sm">
            <div className="min-w-0 flex-1 basis-56">
              <p className="font-medium break-words">{r.kind === "INSTAGRAM" ? "@" : ""}{r.name}</p>
              <p className="text-xs text-neutral-500">{r.kind === "INSTAGRAM" ? "Instagram" : "Ad account"}{r.detail && ` · ${r.detail}`}</p>
            </div>
            <select name={`link:${r.key}`} defaultValue={r.clientId} aria-label={`Client for ${r.name}`} className={`${selectClass} w-full sm:w-64`}>
              <option value="">Not linked</option>
              {clients.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select>
          </li>
        ))}
      </ul>
      <Outcome state={state} />
      <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save links"}</Button>
    </form>
  );
}

export function MetaReportForm({ clientId, area, lastMonth, yesterday, ai }: { clientId: string; area: "ADS" | "SOCIAL"; lastMonth: string; yesterday: string; ai: boolean }) {
  const [state, action, pending] = useActionState(bound(createMetaReport, clientId), undefined);
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="space-y-3 text-sm">
      <input type="hidden" name="area" value={area} />
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="cadence">Report</Label>
          <select id="cadence" name="cadence" defaultValue="MONTHLY" className={selectClass}>
            <option value="MONTHLY">Monthly</option>
            <option value="WEEKLY">Weekly</option>
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="date">Any day in the period</Label>
          <Input id="date" type="date" name="date" required defaultValue={lastMonth} max={yesterday} />
        </div>
      </div>
      {ai && (
        <label className="flex cursor-pointer items-start gap-2">
          <input type="checkbox" name="ai" className="mt-0.5 size-4 accent-[#c4531a]" />
          <span>Let the AI draft the summary (the figures and post captions are sent to Anthropic)</span>
        </label>
      )}
      <Outcome state={state} />
      <Button type="submit" disabled={pending}>{pending ? "Gathering figures…" : "Make report"}</Button>
      <p className="text-xs text-neutral-500">It goes to the team leader for review. The client sees it only after it is shared.</p>
    </form>
  );
}

export function SummaryForm({ reportId, summary }: { reportId: string; summary: string }) {
  const [state, action, pending] = useActionState(bound(editReportSummary, reportId), undefined);
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="space-y-3">
      <Textarea name="summary" rows={10} defaultValue={summary} aria-label="Summary the client will read" />
      <Outcome state={state} />
      <Button type="submit" variant="outline" disabled={pending}>{pending ? "Saving…" : "Save summary"}</Button>
    </form>
  );
}
