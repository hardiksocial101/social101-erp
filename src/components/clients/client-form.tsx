"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ClientStatus } from "@/lib/validations/client";
import type { ClientActionState } from "@/app/actions/clients";
import { humanize } from "@/lib/utils";

type Option = { id: string; label: string };

export function ClientForm({
  action,
  managers,
  defaults,
  withContact,
  submitLabel,
}: {
  action: (state: ClientActionState, formData: FormData) => Promise<ClientActionState>;
  managers: Option[];
  defaults?: {
    name: string;
    industry: string;
    website: string;
    status: string;
    accountManagerId: string;
    startDate: string;
    notes: string;
  };
  withContact?: boolean;
  submitLabel: string;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const statusItems = Object.fromEntries(ClientStatus.map((s) => [s, humanize(s)]));
  const managerItems = { none: "Unassigned", ...Object.fromEntries(managers.map((m) => [m.id, m.label])) };

  return (
    <form action={formAction} className="grid max-w-2xl grid-cols-1 gap-4 sm:grid-cols-2">
      <div className="space-y-2">
        <Label htmlFor="name">Client name</Label>
        <Input id="name" name="name" defaultValue={defaults?.name} required />
      </div>
      <div className="space-y-2">
        <Label htmlFor="industry">Industry</Label>
        <Input id="industry" name="industry" defaultValue={defaults?.industry} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="website">Website</Label>
        <Input id="website" name="website" defaultValue={defaults?.website} placeholder="https://" />
      </div>
      <div className="space-y-2">
        <Label htmlFor="startDate">Client since</Label>
        <Input id="startDate" name="startDate" type="date" defaultValue={defaults?.startDate} required />
      </div>
      <div className="space-y-2">
        <Label htmlFor="status">Status</Label>
        <Select name="status" items={statusItems} defaultValue={defaults?.status ?? "ACTIVE"}>
          <SelectTrigger id="status" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {ClientStatus.map((s) => (
              <SelectItem key={s} value={s}>
                {humanize(s)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2">
        <Label htmlFor="accountManagerId">Account manager</Label>
        <Select name="accountManagerId" items={managerItems} defaultValue={defaults?.accountManagerId || "none"}>
          <SelectTrigger id="accountManagerId" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">Unassigned</SelectItem>
            {managers.map((m) => (
              <SelectItem key={m.id} value={m.id}>
                {m.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2 sm:col-span-2">
        <Label htmlFor="notes">Notes</Label>
        <Textarea id="notes" name="notes" defaultValue={defaults?.notes} rows={3} />
      </div>

      {withContact && (
        <>
          <p className="pt-2 text-sm font-medium text-neutral-700 sm:col-span-2">Primary contact (optional)</p>
          <div className="space-y-2">
            <Label htmlFor="contactName">Name</Label>
            <Input id="contactName" name="contactName" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="contactEmail">Email</Label>
            <Input id="contactEmail" name="contactEmail" type="email" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="contactPhone">Phone</Label>
            <Input id="contactPhone" name="contactPhone" />
          </div>
        </>
      )}

      {state?.error && <p className="text-sm text-destructive sm:col-span-2">{state.error}</p>}

      <div className="sm:col-span-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : submitLabel}
        </Button>
      </div>
    </form>
  );
}
