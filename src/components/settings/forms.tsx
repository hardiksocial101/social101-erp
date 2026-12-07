"use client";

import { useActionState } from "react";
import { addDepartment, saveCompany, saveLeaveType, saveLeaveAllowance, saveLeaveStart, saveWorkRules, sendTestEmail } from "@/app/actions/settings";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { bound } from "@/lib/bound-action";

type State = { error?: string; ok?: boolean } | undefined;

function Feedback({ state }: { state: State }) {
  if (state?.error) return <p role="alert" className="text-sm text-destructive">{state.error}</p>;
  if (state?.ok) return <p role="status" className="text-sm text-success">Saved.</p>;
  return null;
}

function Field({ name, label, ...props }: React.ComponentProps<"input"> & { name: string; label: string }) {
  return (
    <div className="space-y-2">
      <Label htmlFor={name}>{label}</Label>
      <Input id={name} name={name} {...props} />
    </div>
  );
}

export function CompanyForm({ values }: { values: { name: string; address: string; signatoryName: string; signatoryTitle: string } }) {
  const [state, action, pending] = useActionState(saveCompany, undefined);
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="space-y-4">
      <Field name="name" label="Company name" required defaultValue={values.name} />
      <div className="space-y-2">
        <Label htmlFor="address">Address (printed on letters)</Label>
        <Textarea id="address" name="address" rows={3} defaultValue={values.address} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field name="signatoryName" label="Who signs letters" defaultValue={values.signatoryName} />
        <Field name="signatoryTitle" label="Their title" defaultValue={values.signatoryTitle} />
      </div>
      <Feedback state={state} />
      <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save company details"}</Button>
    </form>
  );
}

const RULES = [
  { name: "requireDailyPlan", label: "Require the daily to-do list", help: "Staff fill it in the pop-up before using the app. Admins can always skip." },
  { name: "requireDailyReport", label: "Require a work report before check-out", help: "Applies to everyone except admins." },
  { name: "weeklyReportPenalty", label: "Mark a day absent when the weekly report is missed", help: "That absence also reduces pay in payroll." },
  { name: "emailNotifications", label: "Email a copy of notifications", help: "Needs a sending mailbox set in the hosting settings." },
  { name: "birthdayWishes", label: "Wish people on their birthday", help: "Posts a message in #general on the day and tells the person." },
  { name: "requireTwoStep", label: "Require two-step sign-in for everyone", help: "Admins, HR and accountants always need it. On: everyone does, and anyone without it is signed out and sets it up at next sign-in." },
] as const;

export function WorkRulesForm({ values }: { values: Record<(typeof RULES)[number]["name"], boolean> & { minDailyTodos: number; autoCheckOut: boolean; weekdayStart: string; weekdayEnd: string; saturdayStart: string; saturdayEnd: string } }) {
  const [state, action, pending] = useActionState(saveWorkRules, undefined);
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Label htmlFor="minDailyTodos">Minimum to-dos each day</Label>
        <Input id="minDailyTodos" name="minDailyTodos" type="number" min={1} max={20} required defaultValue={values.minDailyTodos} className="w-24" />
      </div>
      <fieldset className="space-y-3 rounded-xl border p-3">
        <legend className="px-1 text-sm font-semibold">Working hours</legend>
        <p className="text-xs text-neutral-500">Sunday is off. These set each person&apos;s monthly hours target and the automatic check-out.</p>
        {([["weekday", "Monday to Friday"], ["saturday", "Saturday"]] as const).map(([day, label]) => (
          <div key={day} className="flex flex-wrap items-center gap-2 text-sm">
            <span className="w-36">{label}</span>
            <Input name={`${day}Start`} type="time" required defaultValue={values[`${day}Start`]} aria-label={`${label} start`} className="w-32" />
            <span>to</span>
            <Input name={`${day}End`} type="time" required defaultValue={values[`${day}End`]} aria-label={`${label} end`} className="w-32" />
          </div>
        ))}
        <label className="flex cursor-pointer items-start gap-3">
          <input type="checkbox" name="autoCheckOut" defaultChecked={values.autoCheckOut} className="mt-0.5 size-4 accent-[#c4531a]" />
          <span>
            <span className="block text-sm font-semibold">Check people out automatically</span>
            <span className="block text-xs text-neutral-500">Anyone who forgets is checked out at their last use of the app that day, and no later than the end of that day&apos;s hours, once the day is over. Their unticked to-dos move to their next day either way.</span>
          </span>
        </label>
      </fieldset>
      {RULES.map((r) => (
        <label key={r.name} className="flex cursor-pointer items-start gap-3 rounded-xl border p-3 has-checked:border-primary/40 has-checked:bg-accent">
          <input type="checkbox" name={r.name} defaultChecked={values[r.name]} className="mt-0.5 size-4 accent-[#c4531a]" />
          <span>
            <span className="block text-sm font-semibold">{r.label}</span>
            <span className="block text-xs text-neutral-500">{r.help}</span>
          </span>
        </label>
      ))}
      <Feedback state={state} />
      <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save rules"}</Button>
    </form>
  );
}

export function DepartmentForm({ count }: { count: number }) {
  const [state, action, pending] = useActionState(addDepartment, undefined);
  return (
    <form action={action} key={count} className="space-y-2">
      <div className="flex gap-2">
        <Input name="name" required maxLength={80} placeholder="New department" aria-label="New department" />
        <Button type="submit" disabled={pending}>Add</Button>
      </div>
      <Feedback state={state} />
    </form>
  );
}

export function LeaveTypeForm({ id, values }: { id: string | null; values?: { name: string; code: string; monthlyDays: number; isPaid: boolean; active: boolean } }) {
  const [state, action, pending] = useActionState(bound(saveLeaveType, id), undefined);
  return (
    <form action={action} onReset={(e) => id && e.preventDefault()} className="space-y-2 rounded-xl border p-3">
      <div className="flex flex-wrap items-center gap-2">
        <Input name="name" required defaultValue={values?.name} placeholder="Name" aria-label="Leave name" className="min-w-40 flex-1" />
        <Input name="code" required defaultValue={values?.code} placeholder="Code" aria-label="Code" className="w-20" />
        <label className="flex items-center gap-1.5 text-sm">
          <Input name="monthlyDays" type="number" min={0} max={10} step={0.5} required defaultValue={values?.monthlyDays ?? 1} aria-label="Paid days a month" className="w-20" /> a month
        </label>
        <label className="flex items-center gap-1.5 text-sm">
          <input type="checkbox" name="isPaid" defaultChecked={values?.isPaid ?? true} className="size-4 accent-[#c4531a]" /> Paid
        </label>
        <label className="flex items-center gap-1.5 text-sm">
          <input type="checkbox" name="active" defaultChecked={values?.active ?? true} className="size-4 accent-[#c4531a]" /> Offered
        </label>
        <Button type="submit" size="sm" variant={id ? "outline" : "default"} disabled={pending}>{id ? "Save" : "Add"}</Button>
      </div>
      <Feedback state={state} />
    </form>
  );
}

export function LeaveStartForm({ value }: { value: string }) {
  const [state, action, pending] = useActionState(saveLeaveStart, undefined);
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <Input name="leaveFrom" type="month" required defaultValue={value} aria-label="Start month" className="w-44" />
        <Button type="submit" size="sm" variant="outline" disabled={pending}>Save</Button>
      </div>
      <Feedback state={state} />
    </form>
  );
}

/** One person's monthly days of each paid leave type; a blank box means the standard figure. */
export function LeaveAllowanceForm({ employeeId, name, types, values }: { employeeId: string; name: string; types: { id: string; name: string; monthlyDays: number }[]; values: Record<string, number> }) {
  const [state, action, pending] = useActionState(bound(saveLeaveAllowance, employeeId), undefined);
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="flex flex-wrap items-center gap-3 py-2">
      <span className="min-w-40 flex-1 text-sm font-medium">{name}</span>
      {types.map((t) => (
        <label key={t.id} className="flex items-center gap-1.5 text-sm text-neutral-500">
          {t.name}
          <Input name={`type:${t.id}`} type="number" min={0} max={10} step={0.5} defaultValue={values[t.id]} placeholder={String(t.monthlyDays)} aria-label={`${name}: ${t.name} days a month`} className="w-20" />
        </label>
      ))}
      <Button type="submit" size="sm" variant="outline" disabled={pending}>Save</Button>
      <Feedback state={state} />
    </form>
  );
}

export function TestEmailButton() {
  const [state, action, pending] = useActionState(sendTestEmail, undefined);
  return (
    <form action={action} className="flex flex-wrap items-center gap-3">
      <Button type="submit" variant="outline" disabled={pending}>{pending ? "Sending…" : "Send me a test email"}</Button>
      {state?.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
      {state?.ok && <p role="status" className="text-sm text-success">{state.message}</p>}
    </form>
  );
}
