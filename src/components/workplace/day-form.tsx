"use client";

import { useActionState } from "react";
import { saveDay } from "@/app/actions/days";
import { selectClass } from "@/components/agency/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { KINDS, SECTORS } from "@/lib/festivals";
import { bound } from "@/lib/bound-action";

type Values = { name: string; date: string; kind: string; note: string; sectors: string[]; check: boolean };

export function DayForm({ dayId, values, resetKey }: { dayId: string | null; values: Values; resetKey?: number }) {
  const [state, action, pending] = useActionState(bound(saveDay, dayId), undefined);
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="space-y-4">
      <div key={resetKey} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-2"><Label htmlFor="name">Name</Label><Input id="name" name="name" required defaultValue={values.name} /></div>
          <div className="space-y-2"><Label htmlFor="date">Date</Label><Input id="date" name="date" type="date" required defaultValue={values.date} /></div>
          <div className="space-y-2">
            <Label htmlFor="kind">Type</Label>
            <select id="kind" name="kind" defaultValue={values.kind} className={selectClass}>{KINDS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select>
          </div>
        </div>
        <div className="space-y-2"><Label htmlFor="note">Content idea</Label><Textarea id="note" name="note" rows={2} defaultValue={values.note} /></div>
        <fieldset className="flex flex-wrap gap-x-4 gap-y-1 rounded-xl border p-3">
          <legend className="px-1 text-xs font-semibold">Suits</legend>
          {SECTORS.map(([key, label]) => (
            <label key={key} className="flex items-center gap-1.5 text-sm"><input type="checkbox" name="sectors" value={key} defaultChecked={values.sectors.includes(key)} className="size-4 accent-[#c4531a]" />{label}</label>
          ))}
        </fieldset>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="check" defaultChecked={values.check} className="size-4 accent-[#c4531a]" />The date still needs confirming</label>
      </div>
      {state?.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
      {state?.ok && <p role="status" className="text-sm text-success">{state.message}</p>}
      <Button type="submit" disabled={pending}>{pending ? "Saving…" : dayId ? "Save" : "Add day"}</Button>
    </form>
  );
}
