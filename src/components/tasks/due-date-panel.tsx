"use client";

import { useActionState } from "react";
import { changeDueDate, decideDueRequest, requestDueDate } from "@/app/actions/task-due";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { bound } from "@/lib/bound-action";

/** The assignee moves the date with a reason, or someone else asks for a different one. */
export function DueDateForm({ taskId, mode, current }: { taskId: string; mode: "change" | "request"; current: string }) {
  const action = mode === "change" ? changeDueDate : requestDueDate;
  const [state, formAction, pending] = useActionState(bound(action, taskId), undefined);
  return (
    <form action={formAction} className="space-y-3 rounded-xl border p-3">
      <p className="text-sm font-semibold">{mode === "change" ? "Change the due date" : "Ask for a different due date"}</p>
      <div className="grid gap-3 sm:grid-cols-[11rem_1fr]">
        <div className="space-y-1.5">
          <Label htmlFor={`due-${mode}`}>{mode === "change" ? "New date" : "Date you need"}</Label>
          <Input id={`due-${mode}`} name="dueDate" type="date" defaultValue={current} required />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`why-${mode}`}>{mode === "change" ? "Why is it moving?" : "Why do you need it then?"}</Label>
          <Input id={`why-${mode}`} name="reason" placeholder={mode === "change" ? "e.g. waiting for the client's photos" : "e.g. the client wants it for the launch"} required minLength={5} />
        </div>
      </div>
      {mode === "request" && <p className="text-xs text-neutral-500">The date only changes if the person doing the task accepts.</p>}
      {state?.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
      {state?.ok && <p role="status" className="text-sm text-success">{mode === "change" ? "Date changed. The team has been told." : "Request sent."}</p>}
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? "Saving…" : mode === "change" ? "Change date" : "Send request"}
      </Button>
    </form>
  );
}

/** Accept or decline a pending request. */
export function DueDecision({ changeId }: { changeId: string }) {
  const [declined, decline, declining] = useActionState(bound(decideDueRequest, changeId, false), undefined);
  const [accepted, accept, accepting] = useActionState(bound(decideDueRequest, changeId, true), undefined);
  const error = declined?.error ?? accepted?.error;
  return (
    <div className="mt-2 space-y-2">
      <form action={decline} className="flex flex-wrap items-center gap-2">
        <Input name="note" placeholder="Reason, if declining" className="h-8 max-w-xs" />
        <Button type="submit" size="sm" variant="outline" disabled={declining || accepting}>Decline</Button>
      </form>
      <form action={accept}>
        <Button type="submit" size="sm" disabled={declining || accepting}>Accept new date</Button>
      </form>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
