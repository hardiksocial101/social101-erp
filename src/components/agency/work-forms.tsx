"use client";

import { useActionState } from "react";
import { giveReportFeedback } from "@/app/actions/review";
import { reviewReport, submitClientReport } from "@/app/actions/client-reports";
import { addRequestNote, createRequest, moveRequest } from "@/app/actions/requests";
import { addShootCost, finishShoot, requestShoot, scheduleShoot } from "@/app/actions/shoots";
import { selectClass } from "@/components/agency/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { AREA_LABEL, ReportArea, REQUEST_LABEL, RequestType } from "@/lib/agency";
import { humanize } from "@/lib/utils";
import { bound } from "@/lib/bound-action";

type Option = { id: string; label: string };
type State = { error?: string; ok?: boolean } | undefined;

function Feedback({ state, saved = "Saved." }: { state: State; saved?: string }) {
  if (state?.error) return <p role="alert" className="text-sm text-destructive">{state.error}</p>;
  if (state?.ok) return <p role="status" className="text-sm text-success">{saved}</p>;
  return null;
}

function Field({ name, label, children }: { name: string; label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <Label htmlFor={name}>{label}</Label>
      {children}
    </div>
  );
}

function Pick({ name, options, placeholder, defaultValue }: { name: string; options: Option[]; placeholder?: string; defaultValue?: string }) {
  return (
    <select id={name} name={name} required defaultValue={defaultValue ?? ""} className={selectClass}>
      {placeholder && <option value="" disabled>{placeholder}</option>}
      {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
    </select>
  );
}

export function RequestForm({ clients, people, client }: { clients: Option[]; people: Option[]; client?: string }) {
  const [state, action, pending] = useActionState(createRequest, undefined);
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field name="clientId" label="Client"><Pick name="clientId" options={clients} placeholder="Choose a client" defaultValue={client} /></Field>
        <Field name="type" label="Type"><Pick name="type" options={RequestType.map((t) => ({ id: t, label: REQUEST_LABEL[t] }))} defaultValue="DESIGN" /></Field>
        <Field name="assigneeId" label="Assign to"><Pick name="assigneeId" options={people} placeholder="Choose a person" /></Field>
        <Field name="dueDate" label="Due"><Input id="dueDate" name="dueDate" type="date" required /></Field>
        <Field name="priority" label="Priority"><Pick name="priority" options={["LOW", "MEDIUM", "HIGH", "URGENT"].map((p) => ({ id: p, label: humanize(p) }))} defaultValue="MEDIUM" /></Field>
        <Field name="title" label="Title"><Input id="title" name="title" required maxLength={150} placeholder="Diwali carousel, 5 slides" /></Field>
      </div>
      <Field name="brief" label="Brief"><Textarea id="brief" name="brief" rows={5} /></Field>
      <Field name="referenceUrl" label="Reference link (optional)"><Input id="referenceUrl" name="referenceUrl" placeholder="https://…" /></Field>
      <Feedback state={state} />
      <Button type="submit" disabled={pending}>{pending ? "Sending…" : "Send request"}</Button>
    </form>
  );
}

export function RequestSteps({ requestId, steps }: { requestId: string; steps: { step: string; label: string; primary: boolean }[] }) {
  const [state, action, pending] = useActionState(bound(moveRequest, requestId), undefined);
  if (steps.length === 0) return <p className="text-sm text-neutral-500">Nothing for you to do on this right now.</p>;
  return (
    <form action={action} onReset={(e) => e.preventDefault()} key={steps.map((s) => s.step).join()} className="space-y-3">
      {steps.some((s) => s.step === "submit") && <Input name="deliveryUrl" placeholder="Link to the finished work (Drive, Figma…)" aria-label="Link to the finished work" />}
      <Textarea name="note" rows={2} placeholder="Note (needed when asking for changes)" aria-label="Note" />
      <div className="flex flex-wrap gap-2">
        {steps.map((s) => (
          <Button key={s.step} type="submit" name="step" value={s.step} disabled={pending} variant={s.primary ? "default" : "outline"}>{s.label}</Button>
        ))}
      </div>
      <Feedback state={state} saved="Done." />
    </form>
  );
}

export function NoteForm({ requestId }: { requestId: string }) {
  const [state, action, pending] = useActionState(bound(addRequestNote, requestId), undefined);
  return (
    <form action={action} className="space-y-2">
      <Textarea name="body" rows={2} required placeholder="Add a comment" aria-label="Comment" />
      <Feedback state={state} saved="Posted." />
      <Button type="submit" size="sm" disabled={pending}>Post</Button>
    </form>
  );
}

export function ShootRequestForm({ clients, client }: { clients: Option[]; client?: string }) {
  const [state, action, pending] = useActionState(requestShoot, undefined);
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field name="clientId" label="Client"><Pick name="clientId" options={clients} placeholder="Choose a client" defaultValue={client} /></Field>
        <Field name="title" label="What is the shoot?"><Input id="title" name="title" required maxLength={150} /></Field>
        <Field name="preferredDate" label="Preferred date (optional)"><Input id="preferredDate" name="preferredDate" type="date" /></Field>
        <Field name="location" label="Location (optional)"><Input id="location" name="location" /></Field>
      </div>
      <Field name="brief" label="Shot list and brief"><Textarea id="brief" name="brief" rows={5} /></Field>
      <Feedback state={state} />
      <Button type="submit" disabled={pending}>{pending ? "Sending…" : "Request shoot"}</Button>
    </form>
  );
}

export function ScheduleForm({
  shootId,
  people,
  values,
}: {
  shootId: string;
  people: Option[];
  values: { date: string; startTime: string; location: string; crew: string[] };
}) {
  const [state, action, pending] = useActionState(bound(scheduleShoot, shootId), undefined);
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field name="date" label="Date"><Input id="date" name="date" type="date" required defaultValue={values.date} /></Field>
        <Field name="startTime" label="Start time"><Input id="startTime" name="startTime" type="time" defaultValue={values.startTime} /></Field>
      </div>
      <Field name="location" label="Location"><Input id="location" name="location" defaultValue={values.location} /></Field>
      <fieldset className="max-h-44 space-y-1 overflow-y-auto rounded-xl border p-3">
        <legend className="px-1 text-xs font-semibold">Crew</legend>
        {people.map((p) => (
          <label key={p.id} className="flex cursor-pointer items-center gap-2 text-sm">
            <input type="checkbox" name="crew" value={p.id} defaultChecked={values.crew.includes(p.id)} className="size-4 accent-[#c4531a]" />
            {p.label}
          </label>
        ))}
      </fieldset>
      <label className="flex items-center gap-2 text-sm text-neutral-600">
        <input type="checkbox" name="allowClash" className="size-4 accent-[#c4531a]" /> Book anyway if someone already has a shoot that day
      </label>
      <Feedback state={state} saved="Scheduled." />
      <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save schedule"}</Button>
    </form>
  );
}

export function FinishShootForm({ shootId, driveUrl, canComplete }: { shootId: string; driveUrl: string; canComplete: boolean }) {
  const [state, action, pending] = useActionState(bound(finishShoot, shootId), undefined);
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="space-y-3">
      <Input name="driveUrl" defaultValue={driveUrl} placeholder="Drive folder with the footage" aria-label="Footage folder link" />
      <div className="flex flex-wrap gap-2">
        {canComplete && <Button type="submit" name="status" value="COMPLETED" disabled={pending}>Mark completed</Button>}
        <Button type="submit" name="status" value="CANCELLED" variant="ghost" disabled={pending}>Cancel shoot</Button>
      </div>
      <Feedback state={state} />
    </form>
  );
}

export function CostForm({ shootId, count }: { shootId: string; count: number }) {
  const [state, action, pending] = useActionState(bound(addShootCost, shootId), undefined);
  return (
    <form action={action} key={count} onReset={(e) => e.preventDefault()} className="space-y-2">
      <div className="flex gap-2">
        <Input name="label" required placeholder="Studio, travel, props…" aria-label="Cost item" />
        <Input name="amount" type="number" min={1} step="any" required placeholder="₹" aria-label="Amount in rupees" className="w-28" />
        <Button type="submit" disabled={pending}>Add</Button>
      </div>
      <Feedback state={state} saved="Added." />
    </form>
  );
}

export function ReportForm({ clients, client, today }: { clients: Option[]; client?: string; today: string }) {
  const [state, action, pending] = useActionState(submitClientReport, undefined);
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field name="clientId" label="Client"><Pick name="clientId" options={clients} placeholder="Choose a client" defaultValue={client} /></Field>
        <Field name="area" label="Area"><Pick name="area" options={ReportArea.map((a) => ({ id: a, label: AREA_LABEL[a] }))} defaultValue="SOCIAL" /></Field>
        <Field name="cadence" label="Report"><Pick name="cadence" options={[{ id: "WEEKLY", label: "Weekly" }, { id: "MONTHLY", label: "Monthly" }]} defaultValue="WEEKLY" /></Field>
        <Field name="date" label="Any date in the week or month covered"><Input id="date" name="date" type="date" required defaultValue={today} /></Field>
      </div>
      <Field name="summary" label="Results and next steps (the client reads this)"><Textarea id="summary" name="summary" rows={8} required /></Field>
      <Field name="url" label="Full report link (optional)"><Input id="url" name="url" placeholder="https://…" /></Field>
      <Feedback state={state} />
      <Button type="submit" disabled={pending}>{pending ? "Submitting…" : "Submit for review"}</Button>
    </form>
  );
}

export function ReviewReportForm({ reportId }: { reportId: string }) {
  const [state, action, pending] = useActionState(bound(reviewReport, reportId), undefined);
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="space-y-3">
      <Textarea name="note" rows={2} placeholder="What needs changing (when returning it)" aria-label="Review note" />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" name="decision" value="share" disabled={pending}>Approve and share with client</Button>
        <Button type="submit" name="decision" value="return" variant="outline" disabled={pending}>Return</Button>
      </div>
      <Feedback state={state} />
    </form>
  );
}

export function ClientFeedbackForm({ token, reportId }: { token: string; reportId: string }) {
  const [state, action, pending] = useActionState(bound(giveReportFeedback, token, reportId), undefined);
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="space-y-3 border-t pt-3">
      <Input name="name" required maxLength={80} placeholder="Your name" aria-label="Your name" autoComplete="name" />
      <fieldset className="flex flex-wrap items-center gap-2">
        <legend className="mb-1 text-sm">How did we do?</legend>
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className="cursor-pointer rounded-full border border-input bg-card px-3.5 py-1.5 text-sm has-checked:border-primary has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/40">
            <input type="radio" name="rating" value={n} required className="sr-only" />
            {n} ★
          </label>
        ))}
      </fieldset>
      <Textarea name="note" rows={2} maxLength={2000} placeholder="Feedback (optional)" aria-label="Feedback" />
      <Feedback state={state} saved="Thank you for the feedback." />
      <Button type="submit" disabled={pending}>Send feedback</Button>
    </form>
  );
}
