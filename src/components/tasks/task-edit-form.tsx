"use client";

import { useActionState } from "react";
import { updateTaskDetails } from "@/app/actions/tasks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TagFields } from "@/components/tasks/tag-fields";
import { TaskPriority } from "@/lib/validations/task";
import { humanize } from "@/lib/utils";
import { bound } from "@/lib/bound-action";

export function TaskEditForm({
  taskId,
  members,
  defaults,
}: {
  taskId: string;
  members: { id: string; label: string }[];
  defaults: { title: string; description: string; priority: string; dueDate: string; assigneeIds: string[]; nature: string; jobRole: string; tags: string; estimateHours: string };
}) {
  const [state, formAction, pending] = useActionState(bound(updateTaskDetails, taskId), undefined);
  const priorityItems = Object.fromEntries(TaskPriority.map((p) => [p, humanize(p)]));

  return (
    <form action={formAction} className="space-y-3">
      <div className="space-y-2">
        <Label htmlFor="title">Title</Label>
        <Input id="title" name="title" defaultValue={defaults.title} required />
      </div>
      <div className="space-y-2">
        <Label htmlFor="description">Description</Label>
        <Textarea id="description" name="description" defaultValue={defaults.description} rows={3} />
      </div>
      <TagFields nature={defaults.nature} jobRole={defaults.jobRole} tags={defaults.tags} />
      <div className="grid grid-cols-3 gap-3">
        <div className="space-y-2">
          <Label htmlFor="priority">Priority</Label>
          <Select name="priority" items={priorityItems} defaultValue={defaults.priority}>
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
          <Input id="dueDate" name="dueDate" type="date" defaultValue={defaults.dueDate} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="estimateHours">Estimate (hours)</Label>
          <Input id="estimateHours" name="estimateHours" inputMode="decimal" placeholder="e.g. 2" defaultValue={defaults.estimateHours} />
        </div>
      </div>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-neutral-700">Assignees</legend>
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          {members.map((m) => (
            <label key={m.id} className="flex items-center gap-2 text-sm text-neutral-700">
              <input
                type="checkbox"
                name="assigneeIds"
                value={m.id}
                defaultChecked={defaults.assigneeIds.includes(m.id)}
                className="h-4 w-4 rounded border-neutral-300"
              />
              {m.label}
            </label>
          ))}
        </div>
      </fieldset>
      {state?.error && <p className="text-sm text-destructive">{state.error}</p>}
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save changes"}
      </Button>
    </form>
  );
}
