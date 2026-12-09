"use client";

import { useActionState, useRef } from "react";
import { createTask } from "@/app/actions/tasks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TagFields } from "@/components/tasks/tag-fields";
import { TaskPriority } from "@/lib/validations/task";
import { humanize } from "@/lib/utils";

export function NewTaskForm({ projectId, members }: { projectId: string; members: { id: string; label: string }[] }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [state, formAction, pending] = useActionState(async (prev: { error?: string } | undefined, fd: FormData) => {
    const result = await createTask(projectId, prev, fd);
    if (!result?.error) formRef.current?.reset();
    return result;
  }, undefined);
  const priorityItems = Object.fromEntries(TaskPriority.map((p) => [p, humanize(p)]));

  return (
    <form ref={formRef} action={formAction} className="space-y-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="space-y-2 sm:col-span-3">
          <Label htmlFor="title">Task</Label>
          <Input id="title" name="title" placeholder="What needs doing?" required />
        </div>
        <div className="space-y-2">
          <Label htmlFor="priority">Priority</Label>
          <Select name="priority" items={priorityItems} defaultValue="MEDIUM">
            <SelectTrigger id="priority" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TaskPriority.map((p) => (
                <SelectItem key={p} value={p}>
                  {humanize(p)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="dueDate">Due date</Label>
          <Input id="dueDate" name="dueDate" type="date" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="estimateHours">Estimate (hours)</Label>
          <Input id="estimateHours" name="estimateHours" inputMode="decimal" placeholder="e.g. 2" />
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="description">Description (optional)</Label>
        <Textarea id="description" name="description" rows={2} />
      </div>
      <TagFields />
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-neutral-700">Assign to</legend>
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          {members.map((m) => (
            <label key={m.id} className="flex items-center gap-2 text-sm text-neutral-700">
              <input type="checkbox" name="assigneeIds" value={m.id} className="h-4 w-4 rounded border-neutral-300" />
              {m.label}
            </label>
          ))}
        </div>
      </fieldset>
      {state?.error && <p className="text-sm text-destructive">{state.error}</p>}
      <Button type="submit" disabled={pending}>
        {pending ? "Adding…" : "Add task"}
      </Button>
    </form>
  );
}
