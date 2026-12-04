"use client";

import { useActionState } from "react";
import { adjustPayslip, createRun, saveRules, saveSalary } from "@/app/actions/payroll";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { bound } from "@/lib/bound-action";

function Field({ name, label, ...props }: React.ComponentProps<"input"> & { name: string; label: string }) {
  return (
    <div className="space-y-2">
      <Label htmlFor={name}>{label}</Label>
      <Input id={name} name={name} type="number" min={0} step="any" required {...props} />
    </div>
  );
}

function Toggle({ name, label, defaultChecked }: { name: string; label: string; defaultChecked: boolean }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="size-4 accent-[#c4531a]" />
      {label}
    </label>
  );
}

function Feedback({ state, saved }: { state: { error?: string; ok?: boolean } | undefined; saved: string }) {
  if (state?.error) return <p role="alert" className="text-sm text-destructive">{state.error}</p>;
  if (state?.ok) return <p role="status" className="text-sm text-success">{saved}</p>;
  return null;
}

export function NewRunForm({ defaultMonth }: { defaultMonth: string }) {
  const [state, action, pending] = useActionState(createRun, undefined);
  return (
    <form action={action} className="flex flex-wrap items-end gap-3">
      <div className="space-y-2">
        <Label htmlFor="month">Month</Label>
        <Input id="month" name="month" type="month" required defaultValue={defaultMonth} className="w-48" />
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? "Calculating…" : "Prepare pay run"}
      </Button>
      <Feedback state={state} saved="" />
    </form>
  );
}

export function SalaryForm({
  employeeId,
  defaults,
}: {
  employeeId: string;
  defaults: { effectiveFrom: string; basic: number; hra: number; special: number; tds: number; pfApplies: boolean; esiApplies: boolean; ptApplies: boolean };
}) {
  const [state, action, pending] = useActionState(bound(saveSalary, employeeId), undefined);
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field name="basic" label="Basic (per month, ₹)" defaultValue={defaults.basic || ""} />
        <Field name="hra" label="House rent allowance (₹)" defaultValue={defaults.hra} />
        <Field name="special" label="Special allowance (₹)" defaultValue={defaults.special} />
        <Field name="tds" label="TDS to deduct each month (₹)" defaultValue={defaults.tds} />
        <Field name="effectiveFrom" label="Starts from" type="date" defaultValue={defaults.effectiveFrom} />
      </div>
      <fieldset className="flex flex-wrap gap-4">
        <legend className="mb-2 text-sm text-neutral-500">Deductions that apply to this person (when switched on for the company)</legend>
        <Toggle name="pfApplies" label="Provident fund" defaultChecked={defaults.pfApplies} />
        <Toggle name="esiApplies" label="ESI" defaultChecked={defaults.esiApplies} />
        <Toggle name="ptApplies" label="Professional tax" defaultChecked={defaults.ptApplies} />
      </fieldset>
      <Feedback state={state} saved="Salary saved." />
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save salary"}
      </Button>
    </form>
  );
}

export function RulesForm({
  rules,
}: {
  rules: {
    pfEnabled: boolean; pfRate: number; pfWageCap: number;
    esiEnabled: boolean; esiEmployeeRate: number; esiEmployerRate: number; esiWageLimit: number;
    ptEnabled: boolean; ptThreshold: number; ptAmount: number;
  };
}) {
  const [state, action, pending] = useActionState(saveRules, undefined);
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="space-y-6">
      <fieldset className="space-y-3">
        <Toggle name="pfEnabled" label="Deduct provident fund (PF)" defaultChecked={rules.pfEnabled} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field name="pfRate" label="Rate on basic (%)" defaultValue={rules.pfRate} />
          <Field name="pfWageCap" label="Basic counted up to (₹)" defaultValue={rules.pfWageCap} />
        </div>
      </fieldset>
      <fieldset className="space-y-3 border-t pt-4">
        <Toggle name="esiEnabled" label="Deduct ESI" defaultChecked={rules.esiEnabled} />
        <div className="grid gap-4 sm:grid-cols-3">
          <Field name="esiEmployeeRate" label="Employee (%)" defaultValue={rules.esiEmployeeRate} />
          <Field name="esiEmployerRate" label="Employer (%)" defaultValue={rules.esiEmployerRate} />
          <Field name="esiWageLimit" label="For monthly wage up to (₹)" defaultValue={rules.esiWageLimit} />
        </div>
      </fieldset>
      <fieldset className="space-y-3 border-t pt-4">
        <Toggle name="ptEnabled" label="Deduct professional tax" defaultChecked={rules.ptEnabled} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field name="ptThreshold" label="When monthly gross is above (₹)" defaultValue={rules.ptThreshold} />
          <Field name="ptAmount" label="Amount per month (₹)" defaultValue={rules.ptAmount} />
        </div>
      </fieldset>
      <p className="text-xs text-neutral-500">Check these rates and limits with your accountant before the first pay run.</p>
      <Feedback state={state} saved="Saved. Recalculate any draft pay run to apply the change." />
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save deductions"}
      </Button>
    </form>
  );
}

export function AdjustForm({ payslipId, values }: { payslipId: string; values: { lopDays: number; bonus: number; tds: number; otherDeduction: number } }) {
  const [state, action, pending] = useActionState(bound(adjustPayslip, payslipId), undefined);
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field name="lopDays" label="Unpaid days" defaultValue={values.lopDays} max={31} />
        <Field name="bonus" label="Bonus / incentive (₹)" defaultValue={values.bonus} />
        <Field name="tds" label="TDS (₹)" defaultValue={values.tds} />
        <Field name="otherDeduction" label="Other deductions (₹)" defaultValue={values.otherDeduction} />
      </div>
      <Feedback state={state} saved="Payslip updated." />
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Update payslip"}
      </Button>
    </form>
  );
}
