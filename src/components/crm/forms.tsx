"use client";

import { useActionState, useState } from "react";
import { logActivity, retryMetaLead, saveLead, setStage } from "@/app/actions/crm";
import { selectClass } from "@/components/agency/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { SERVICE_LABEL, Service } from "@/lib/agency";
import { SOURCE_LABEL, SOURCES, STAGE_LABEL, STAGES } from "@/lib/crm-shared";
import { bound } from "@/lib/bound-action";

export type LeadValues = { name: string; company: string; phone: string; email: string; city: string; budget: string; value: string; message: string; source: string; services: string[] };

const Status = ({ state }: { state: { error?: string; ok?: boolean; message?: string } | undefined }) => (
  <>
    {state?.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
    {state?.ok && <p role="status" className="text-sm text-success">{state.message ?? "Saved."}</p>}
  </>
);

export function LeadForm({ leadId, values }: { leadId: string | null; values: LeadValues }) {
  const [state, action, pending] = useActionState(bound(saveLead, leadId), undefined);
  const text = (name: keyof LeadValues, label: string, props: React.ComponentProps<typeof Input> = {}) => (
    <div className="space-y-2"><Label htmlFor={name}>{label}</Label><Input id={name} name={name} defaultValue={values[name] as string} {...props} /></div>
  );
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        {text("name", "Name", { required: true })}
        {text("company", "Company or brand")}
        {text("phone", "Phone", { type: "tel" })}
        {text("email", "Email", { type: "email" })}
        {text("city", "City")}
        <div className="space-y-2">
          <Label htmlFor="source">Came from</Label>
          <select id="source" name="source" defaultValue={values.source} className={selectClass}>{SOURCES.map((s) => <option key={s} value={s}>{SOURCE_LABEL[s]}</option>)}</select>
        </div>
        {text("budget", "Their budget, in their words")}
        {text("value", "Expected value (₹)", { type: "number", min: 0 })}
      </div>
      <fieldset className="flex flex-wrap gap-x-4 gap-y-1 rounded-xl border p-3">
        <legend className="px-1 text-xs font-semibold">Interested in</legend>
        {Service.map((s) => <label key={s} className="flex items-center gap-1.5 text-sm"><input type="checkbox" name="services" value={s} defaultChecked={values.services.includes(s)} className="size-4 accent-[#c4531a]" />{SERVICE_LABEL[s]}</label>)}
      </fieldset>
      <div className="space-y-2"><Label htmlFor="message">What they need</Label><Textarea id="message" name="message" rows={3} defaultValue={values.message} /></div>
      <Status state={state} />
      <Button type="submit" disabled={pending}>{pending ? "Saving…" : leadId ? "Save details" : "Add lead"}</Button>
    </form>
  );
}

export function StageForm({ leadId, stage }: { leadId: string; stage: string }) {
  const [state, action, pending] = useActionState(bound(setStage, leadId), undefined);
  const [chosen, setChosen] = useState(stage);
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <select name="stage" aria-label="Stage" value={chosen} onChange={(e) => setChosen(e.target.value)} className={`${selectClass} w-48`}>{STAGES.map((s) => <option key={s} value={s}>{STAGE_LABEL[s]}</option>)}</select>
        <Button type="submit" variant="outline" disabled={pending || chosen === stage}>Move</Button>
      </div>
      {chosen === "LOST" && <Input name="lostReason" required aria-label="Why it was lost" placeholder="Why was it lost?" />}
      <Status state={state} />
    </form>
  );
}

export function ActivityForm({ leadId, count }: { leadId: string; count: number }) {
  const [state, action, pending] = useActionState(bound(logActivity, leadId), undefined);
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="space-y-3">
      <div key={count} className="space-y-3">
        <select name="kind" aria-label="What happened" className={`${selectClass} w-48`}>
          <option value="CALL">Called</option><option value="WHATSAPP">Messaged on WhatsApp</option><option value="EMAIL">Emailed</option><option value="MEETING">Met</option><option value="NOTE">Note only</option>
        </select>
        <Textarea name="body" rows={3} aria-label="Details" placeholder="What was said, and what's next" />
        <div className="space-y-1"><Label htmlFor="followUp">Follow up on (India time)</Label><Input id="followUp" name="followUp" type="datetime-local" className="w-60" /></div>
      </div>
      <Status state={state} />
      <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save"}</Button>
    </form>
  );
}

export function RetryMeta({ leadId }: { leadId: string }) {
  const [state, action, pending] = useActionState(bound(retryMetaLead, leadId), undefined);
  return (
    <form action={action} className="flex flex-wrap items-center gap-3">
      <Button type="submit" size="sm" disabled={pending}>{pending ? "Asking Meta…" : "Fetch their answers"}</Button>
      <Status state={state} />
    </form>
  );
}
