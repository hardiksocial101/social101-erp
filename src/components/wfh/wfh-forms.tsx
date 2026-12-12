"use client";

import { useRouter } from "next/navigation";
import { useActionState, useRef } from "react";
import { cancelWfh, decideWfh, requestWfh } from "@/app/actions/wfh";
import { selectClass } from "@/components/agency/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { bound } from "@/lib/bound-action";

/** Ask to work from home. HR and admins get a person picker to record it for someone. */
export function WfhForm({ today, people }: { today: string; people?: { id: string; label: string }[] }) {
  const ref = useRef<HTMLFormElement>(null);
  const [state, formAction, pending] = useActionState(async (prev: Awaited<ReturnType<typeof requestWfh>>, fd: FormData) => {
    const result = await requestWfh(prev, fd);
    if (result?.ok) ref.current?.reset();
    return result;
  }, undefined);

  return (
    <form ref={ref} action={formAction} className="space-y-4">
      {people && (
        <div className="space-y-1.5">
          <Label htmlFor="wfh-who">For</Label>
          <select id="wfh-who" name="employeeId" defaultValue="" className={selectClass}>
            <option value="">Me</option>
            {people.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
          <p className="text-xs text-neutral-500">Choosing someone else records it as approved.</p>
        </div>
      )}
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <Label htmlFor="wfh-start">First day</Label>
          <Input id="wfh-start" name="startDate" type="date" min={people ? undefined : today} required />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="wfh-end">Last day</Label>
          <Input id="wfh-end" name="endDate" type="date" min={people ? undefined : today} required />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="wfh-reason">Reason</Label>
        <Textarea id="wfh-reason" name="reason" required minLength={3} maxLength={300} placeholder="e.g. Waiting for a repair at home, will be reachable all day" />
      </div>
      {state?.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
      {state?.ok && <p role="status" className="text-sm text-success">Sent.</p>}
      <Button type="submit" disabled={pending}>{pending ? "Sending…" : "Send request"}</Button>
    </form>
  );
}

/** Approve or decline a request that is waiting. */
export function WfhDecision({ requestId }: { requestId: string }) {
  const [rejected, reject, rejecting] = useActionState(bound(decideWfh, requestId, "REJECTED"), undefined);
  const [approved, approve, approving] = useActionState(bound(decideWfh, requestId, "APPROVED"), undefined);
  const error = rejected?.error ?? approved?.error;
  return (
    <div className="space-y-2">
      <form action={approve}>
        <Button type="submit" size="sm" disabled={approving || rejecting}>Approve</Button>
      </form>
      <form action={reject} className="flex flex-wrap items-center gap-2">
        <Input name="comments" placeholder="Reason, if declining" aria-label="Reason, if declining" className="h-8 w-44" />
        <Button type="submit" size="sm" variant="outline" disabled={approving || rejecting}>Decline</Button>
      </form>
      {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
    </div>
  );
}

export function WfhCancel({ requestId, label = "Cancel" }: { requestId: string; label?: string }) {
  const [state, action, pending] = useActionState(bound(cancelWfh, requestId), undefined);
  return (
    <form action={action} className="space-y-1">
      <Button type="submit" size="sm" variant="outline" disabled={pending}>{pending ? "…" : label}</Button>
      {state?.error && <p role="alert" className="text-xs text-destructive">{state.error}</p>}
    </form>
  );
}

/** On the morning check-in screen: the way to ask for today when you can't reach the Work from home page yet. */
export function WfhAskToday({ today }: { today: string }) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(requestWfh, undefined);
  if (state?.ok) {
    return (
      <div className="mt-4 space-y-2 rounded-2xl border bg-muted/40 p-3 text-sm">
        <p>Sent to your manager. Once it&apos;s approved, you can carry on without checking in with your location.</p>
        <Button type="button" size="sm" variant="outline" onClick={() => router.refresh()}>It&apos;s approved, continue</Button>
      </div>
    );
  }
  return (
    <details className="mt-4 rounded-2xl border p-3 text-sm">
      <summary className="cursor-pointer font-medium">Working from home today?</summary>
      <form action={formAction} className="mt-3 space-y-2">
        <input type="hidden" name="startDate" value={today} />
        <input type="hidden" name="endDate" value={today} />
        <Label htmlFor="wfh-today-reason">Why?</Label>
        <Input id="wfh-today-reason" name="reason" required minLength={3} maxLength={300} placeholder="e.g. Not well enough to travel" />
        {state?.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
        <Button type="submit" size="sm" disabled={pending}>{pending ? "Sending…" : "Ask my manager"}</Button>
      </form>
    </details>
  );
}
