"use client";

import { useActionState, useRef } from "react";
import { addClientTask } from "@/app/actions/client-todos";
import { selectClass } from "@/components/agency/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { bound } from "@/lib/bound-action";

export function ClientTaskForm({ clientId, people, projects }: { clientId: string; people: { id: string; label: string }[]; projects: { id: string; name: string }[] }) {
  const ref = useRef<HTMLFormElement>(null);
  const action = bound(addClientTask, clientId);
  const [state, formAction, pending] = useActionState(async (prev: Awaited<ReturnType<typeof addClientTask>>, fd: FormData) => {
    const result = await action(prev, fd);
    if (result?.ok) ref.current?.reset();
    return result;
  }, undefined);

  return (
    <form ref={ref} action={formAction} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-6">
        <div className="space-y-1.5 sm:col-span-6">
          <Label htmlFor="ct-title">Task</Label>
          <Input id="ct-title" name="title" placeholder="What needs doing for this client?" required />
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="ct-who">Give to</Label>
          <select id="ct-who" name="assigneeId" required defaultValue="" className={selectClass}>
            <option value="" disabled>Choose a person</option>
            {people.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="ct-project">Project</Label>
          <select id="ct-project" name="projectId" defaultValue="" className={selectClass}>
            <option value="">General work</option>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="ct-due">Due</Label>
          <Input id="ct-due" name="dueDate" type="date" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="ct-hours">Hours</Label>
          <Input id="ct-hours" name="estimateHours" inputMode="decimal" placeholder="2" />
        </div>
        <input type="hidden" name="priority" value="MEDIUM" />
      </div>
      {state?.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
      {state?.ok && <p role="status" className="text-sm text-success">Task given. They have been told.</p>}
      <Button type="submit" size="sm" disabled={pending}>{pending ? "Adding…" : "Give task"}</Button>
    </form>
  );
}
