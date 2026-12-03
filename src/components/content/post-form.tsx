"use client";

import { useActionState } from "react";
import type { ContentActionState } from "@/app/actions/content";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Platform, PLATFORM_LABEL, PostFormat } from "@/lib/content";
import { humanize } from "@/lib/utils";

type Option = { id: string; label: string };

export type PostDefaults = {
  clientId?: string;
  title?: string;
  caption?: string;
  platforms?: string[];
  format?: string;
  scheduledFor?: string;
  scheduledTime?: string;
  assetUrl?: string;
  assigneeId?: string;
};

export function PostForm({
  action,
  employees,
  clients,
  defaults = {},
  submitLabel,
}: {
  action: (state: ContentActionState, formData: FormData) => Promise<ContentActionState>;
  employees: Option[];
  clients?: Option[]; // only when creating
  defaults?: PostDefaults;
  submitLabel: string;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const formatItems = Object.fromEntries(PostFormat.map((f) => [f, humanize(f)]));
  const assigneeItems = { none: "Unassigned", ...Object.fromEntries(employees.map((e) => [e.id, e.label])) };

  return (
    // onReset keeps what was typed when the server returns an error.
    <form action={formAction} onReset={(e) => e.preventDefault()} className="space-y-5">
      {clients && (
        <div className="space-y-2">
          <Label htmlFor="clientId">Client</Label>
          <Select name="clientId" items={Object.fromEntries(clients.map((c) => [c.id, c.label]))} defaultValue={defaults.clientId}>
            <SelectTrigger id="clientId" className="w-full">
              <SelectValue placeholder="Choose a client" />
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
      )}

      <div className="space-y-2">
        <Label htmlFor="title">Title</Label>
        <Input id="title" name="title" required maxLength={200} defaultValue={defaults.title} placeholder="Diwali offer carousel" />
      </div>

      <div className="space-y-2">
        <Label htmlFor="caption">Caption</Label>
        <Textarea id="caption" name="caption" rows={6} maxLength={5000} defaultValue={defaults.caption} placeholder="Write the caption and hashtags" />
      </div>

      <fieldset className="space-y-2">
        <legend className="mb-2 text-sm font-medium">Platforms</legend>
        <div className="flex flex-wrap gap-2">
          {Platform.map((p) => (
            <label
              key={p}
              className="cursor-pointer rounded-full border border-input bg-card px-3.5 py-1.5 text-sm transition-colors select-none hover:bg-accent has-checked:border-primary has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/40"
            >
              <input type="checkbox" name="platforms" value={p} defaultChecked={defaults.platforms?.includes(p)} className="sr-only" />
              {PLATFORM_LABEL[p]}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="scheduledFor">Publish date</Label>
          <Input id="scheduledFor" name="scheduledFor" type="date" required defaultValue={defaults.scheduledFor} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="scheduledTime">Time (optional)</Label>
          <Input id="scheduledTime" name="scheduledTime" type="time" defaultValue={defaults.scheduledTime} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="format">Format</Label>
          <Select name="format" items={formatItems} defaultValue={defaults.format ?? "POST"}>
            <SelectTrigger id="format" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PostFormat.map((f) => (
                <SelectItem key={f} value={f}>
                  {humanize(f)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="assigneeId">Assigned to</Label>
          <Select name="assigneeId" items={assigneeItems} defaultValue={defaults.assigneeId || "none"}>
            <SelectTrigger id="assigneeId" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Unassigned</SelectItem>
              {employees.map((e) => (
                <SelectItem key={e.id} value={e.id}>
                  {e.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="assetUrl">Link to video or design file (optional)</Label>
        <Input id="assetUrl" name="assetUrl" defaultValue={defaults.assetUrl} placeholder="https://drive.google.com/…" />
      </div>

      {state?.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
      {state?.ok && <p role="status" className="text-sm text-success">Saved.</p>}

      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : submitLabel}
      </Button>
    </form>
  );
}
