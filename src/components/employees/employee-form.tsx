"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { EmploymentType, EmployeeStatus, UserRole, type EmployeeFormValues } from "@/lib/validations/employee";
import type { EmployeeFormState } from "@/app/actions/employees";
import { JOB_LABEL, JobRole } from "@/lib/agency";
import { ROLE_LABEL } from "@/lib/modules";
import { humanize } from "@/lib/utils";

type Option = { id: string; label: string };

export function EmployeeForm({
  action,
  departments,
  managers,
  defaultValues,
  suggestedCode,
  submitLabel,
}: {
  action: (state: EmployeeFormState, formData: FormData) => Promise<EmployeeFormState>;
  departments: Option[];
  managers: Option[];
  defaultValues?: Partial<EmployeeFormValues>;
  suggestedCode?: string;
  submitLabel: string;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);

  const departmentItems = Object.fromEntries(departments.map((d) => [d.id, d.label]));
  const managerItems = { none: "No manager", ...Object.fromEntries(managers.map((m) => [m.id, m.label])) };
  const employmentTypeItems = Object.fromEntries(EmploymentType.map((t) => [t, humanize(t)]));
  const statusItems = Object.fromEntries(EmployeeStatus.map((s) => [s, humanize(s)]));
  const roleItems = Object.fromEntries(UserRole.map((r) => [r, ROLE_LABEL[r]]));

  return (
    <form action={formAction} onReset={(e) => e.preventDefault()} className="grid max-w-2xl grid-cols-1 gap-4 sm:grid-cols-2">
      <div className="space-y-2">
        <Label htmlFor="firstName">First name</Label>
        <Input id="firstName" name="firstName" defaultValue={defaultValues?.firstName} required />
      </div>
      <div className="space-y-2">
        <Label htmlFor="lastName">Last name</Label>
        <Input id="lastName" name="lastName" defaultValue={defaultValues?.lastName} required />
      </div>

      <div className="space-y-2">
        <Label htmlFor="email">Email</Label>
        <Input id="email" name="email" type="email" defaultValue={defaultValues?.email} required />
      </div>
      <div className="space-y-2">
        <Label htmlFor="password">
          {defaultValues ? "New password (leave blank to keep current)" : "Initial password"}
        </Label>
        <Input id="password" name="password" type="password" placeholder="At least 10 characters" />
      </div>

      <div className="space-y-2">
        <Label htmlFor="employeeCode">Employee code</Label>
        <Input id="employeeCode" name="employeeCode" defaultValue={defaultValues?.employeeCode ?? suggestedCode} required />
      </div>
      <div className="space-y-2">
        <Label htmlFor="designation">Designation</Label>
        <Input id="designation" name="designation" defaultValue={defaultValues?.designation} required />
      </div>

      <div className="space-y-2">
        <Label htmlFor="dateOfBirth">Birthday</Label>
        <Input id="dateOfBirth" name="dateOfBirth" type="date" defaultValue={defaultValues?.dateOfBirth ?? ""} />
      </div>

      <div className="space-y-2">
        <Label htmlFor="jobRole">Client team function</Label>
        <select id="jobRole" name="jobRole" defaultValue={defaultValues?.jobRole ?? ""} className="h-10 w-full cursor-pointer rounded-xl border border-input bg-card px-3 text-sm">
          <option value="">Not part of a client team</option>
          {JobRole.map((r) => (
            <option key={r} value={r}>
              {JOB_LABEL[r]}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-2">
        <Label htmlFor="departmentId">Department</Label>
        <Select name="departmentId" items={departmentItems} defaultValue={defaultValues?.departmentId}>
          <SelectTrigger id="departmentId" className="w-full">
            <SelectValue placeholder="Select department" />
          </SelectTrigger>
          <SelectContent>
            {departments.map((d) => (
              <SelectItem key={d.id} value={d.id}>
                {d.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2">
        <Label htmlFor="managerId">Manager</Label>
        <Select name="managerId" items={managerItems} defaultValue={defaultValues?.managerId || "none"}>
          <SelectTrigger id="managerId" className="w-full">
            <SelectValue placeholder="No manager" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">No manager</SelectItem>
            {managers.map((m) => (
              <SelectItem key={m.id} value={m.id}>
                {m.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-2">
        <Label htmlFor="employmentType">Employment type</Label>
        <Select
          name="employmentType"
          items={employmentTypeItems}
          defaultValue={defaultValues?.employmentType ?? "FULL_TIME"}
        >
          <SelectTrigger id="employmentType" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {EmploymentType.map((t) => (
              <SelectItem key={t} value={t}>
                {humanize(t)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2">
        <Label htmlFor="status">Status</Label>
        <Select name="status" items={statusItems} defaultValue={defaultValues?.status ?? "ACTIVE"}>
          <SelectTrigger id="status" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {EmployeeStatus.map((s) => (
              <SelectItem key={s} value={s}>
                {humanize(s)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-2">
        <Label htmlFor="role">Role (decides what they can open)</Label>
        <Select name="role" items={roleItems} defaultValue={defaultValues?.role ?? "EMPLOYEE"}>
          <SelectTrigger id="role" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {UserRole.map((r) => (
              <SelectItem key={r} value={r}>
                {ROLE_LABEL[r]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2">
        <Label htmlFor="dateOfJoining">Date of joining</Label>
        <Input
          id="dateOfJoining"
          name="dateOfJoining"
          type="date"
          defaultValue={defaultValues?.dateOfJoining}
          required
        />
      </div>

      <div className="space-y-2 sm:col-span-2">
        <Label htmlFor="phone">Phone</Label>
        <Input id="phone" name="phone" defaultValue={defaultValues?.phone} />
      </div>

      {state?.error && <p className="text-sm text-destructive sm:col-span-2">{state.error}</p>}

      <div className="sm:col-span-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : submitLabel}
        </Button>
      </div>
    </form>
  );
}
