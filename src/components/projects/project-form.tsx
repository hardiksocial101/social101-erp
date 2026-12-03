"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ProjectStatus } from "@/lib/validations/project";
import type { ProjectActionState } from "@/app/actions/projects";
import { humanize } from "@/lib/utils";

type Option = { id: string; label: string };

export function ProjectForm({
  action,
  clients,
  employees,
  defaults,
  submitLabel,
}: {
  action: (state: ProjectActionState, formData: FormData) => Promise<ProjectActionState>;
  clients: Option[];
  employees: Option[];
  defaults?: {
    clientId?: string;
    name?: string;
    description?: string;
    status?: string;
    startDate?: string;
    dueDate?: string;
    ownerId?: string;
    memberIds?: string[];
  };
  submitLabel: string;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const clientItems = Object.fromEntries(clients.map((c) => [c.id, c.label]));
  const employeeItems = Object.fromEntries(employees.map((e) => [e.id, e.label]));
  const statusItems = Object.fromEntries(ProjectStatus.map((s) => [s, humanize(s)]));

  return (
    <form action={formAction} className="grid max-w-2xl grid-cols-1 gap-4 sm:grid-cols-2">
      <div className="space-y-2">
        <Label htmlFor="clientId">Client</Label>
        <Select name="clientId" items={clientItems} defaultValue={defaults?.clientId}>
          <SelectTrigger id="clientId" className="w-full">
            <SelectValue placeholder="Select client" />
          </SelectTrigger>
          <SelectContent>
            {clients.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2">
        <Label htmlFor="name">Project name</Label>
        <Input id="name" name="name" defaultValue={defaults?.name} required />
      </div>
      <div className="space-y-2 sm:col-span-2">
        <Label htmlFor="description">Description</Label>
        <Textarea id="description" name="description" defaultValue={defaults?.description} rows={3} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="status">Status</Label>
        <Select name="status" items={statusItems} defaultValue={defaults?.status ?? "ACTIVE"}>
          <SelectTrigger id="status" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {ProjectStatus.map((s) => (
              <SelectItem key={s} value={s}>
                {humanize(s)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2">
        <Label htmlFor="ownerId">Owner</Label>
        <Select name="ownerId" items={employeeItems} defaultValue={defaults?.ownerId}>
          <SelectTrigger id="ownerId" className="w-full">
            <SelectValue placeholder="Select owner" />
          </SelectTrigger>
          <SelectContent>
            {employees.map((e) => (
              <SelectItem key={e.id} value={e.id}>
                {e.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2">
        <Label htmlFor="startDate">Start date</Label>
        <Input id="startDate" name="startDate" type="date" defaultValue={defaults?.startDate} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="dueDate">Due date</Label>
        <Input id="dueDate" name="dueDate" type="date" defaultValue={defaults?.dueDate} />
      </div>

      <fieldset className="space-y-2 sm:col-span-2">
        <legend className="text-sm font-medium text-neutral-700">Team members (owner is always included)</legend>
        <div className="grid grid-cols-2 gap-2">
          {employees.map((e) => (
            <label key={e.id} className="flex items-center gap-2 text-sm text-neutral-700">
              <input
                type="checkbox"
                name="memberIds"
                value={e.id}
                defaultChecked={defaults?.memberIds?.includes(e.id)}
                className="h-4 w-4 rounded border-neutral-300"
              />
              {e.label}
            </label>
          ))}
        </div>
      </fieldset>

      {state?.error && <p className="text-sm text-destructive sm:col-span-2">{state.error}</p>}

      <div className="sm:col-span-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : submitLabel}
        </Button>
      </div>
    </form>
  );
}
