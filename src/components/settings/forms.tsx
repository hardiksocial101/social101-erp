"use client";

import { useActionState } from "react";
import { addDepartment, saveCompany, saveLeaveType, saveWorkRules, sendTestEmail } from "@/app/actions/settings";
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

export function WorkRulesForm({ values }: { values: Record<(typeof RULES)[number]["name"], boolean> & { minDailyTodos: number; autoCheckOut: string } }) {
  const [state, action, pending] = useActionState(saveWorkRules, undefined);
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Label htmlFor="minDailyTodos">Minimum to-dos each day</Label>
        <Input id="minDailyTodos" name="minDailyTodos" type="number" min={1} max={20} required defaultValue={values.minDailyTodos} className="w-24" />
      </div>
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-3">
          <Label htmlFor="autoCheckOut">Automatic check-out time</Label>
          <Input id="autoCheckOut" name="autoCheckOut" type="time" defaultValue={values.autoCheckOut} className="w-32" />
        </div>
        <p className="text-xs text-neutral-500">Anyone who forgets to check out is given this time once the day is over, and their unticked to-dos move to their next day. Leave it empty to turn it off.</p>
      </div>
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

export function LeaveTypeForm({ id, values }: { id: string | null; values?: { name: string; code: string; days: number; isPaid: boolean } }) {
  const [state, action, pending] = useActionState(bound(saveLeaveType, id), undefined);
  return (
    <form action={action} onReset={(e) => id && e.preventDefault()} className="space-y-2 rounded-xl border p-3">
      <div className="flex flex-wrap items-center gap-2">
        <Input name="name" required defaultValue={values?.name} placeholder="Name" aria-label="Leave name" className="min-w-40 flex-1" />
        <Input name="code" required defaultValue={values?.code} placeholder="Code" aria-label="Code" className="w-20" />
        <Input name="days" type="number" min={0} max={365} required defaultValue={values?.days} placeholder="Days" aria-label="Days per year" className="w-24" />
        <label className="flex items-center gap-1.5 text-sm">
          <input type="checkbox" name="isPaid" defaultChecked={values?.isPaid ?? true} className="size-4 accent-[#c4531a]" /> Paid
        </label>
        <Button type="submit" size="sm" variant={id ? "outline" : "default"} disabled={pending}>{id ? "Save" : "Add"}</Button>
      </div>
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
