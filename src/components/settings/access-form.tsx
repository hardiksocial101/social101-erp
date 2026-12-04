"use client";

import { useActionState } from "react";
import { Lock } from "lucide-react";
import { resetModuleAccess, saveModuleAccess, setUserRole } from "@/app/actions/settings";
import { selectClass } from "@/components/agency/ui";
import { Button } from "@/components/ui/button";
import { ADJUSTABLE_ROLES, FIXED, MODULE_GROUPS, MODULES, OTHER_RULES, ROLE_LABEL, ROLES, roleCan, type AccessChanges, type AdjustableKey } from "@/lib/modules";
import type { Role } from "@/lib/session";
import { cn } from "@/lib/utils";
import { bound } from "@/lib/bound-action";

function Feedback({ state }: { state: { error?: string; ok?: boolean; message?: string } | undefined }) {
  if (state?.error) return <p role="alert" className="text-sm text-destructive">{state.error}</p>;
  if (state?.ok) return <p role="status" className="text-sm text-success">{state.message ?? "Saved."}</p>;
  return null;
}

const listed = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0]);

/** Rules that can't be switched, shown so nobody has to guess who sees money and leads. */
export function FixedRules() {
  const rules = [
    ...Object.values(FIXED).map((rule) => ({ label: rule.label, who: `${listed(rule.roles.map((r) => ROLE_LABEL[r as Role]))} only`, hint: rule.hint })),
    ...OTHER_RULES,
  ];
  return (
    <ul className="space-y-2">
      {rules.map((rule) => (
        <li key={rule.label} className="flex items-start gap-3 rounded-xl border bg-muted p-3 text-sm">
          <Lock aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />
          <span className="min-w-0">
            <span className="block font-semibold">{rule.label}: {rule.who}</span>
            <span className="block text-xs text-neutral-500">{rule.hint}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

export function AccessForm({ changes }: { changes: AccessChanges }) {
  const [state, action, pending] = useActionState(saveModuleAccess, undefined);
  const keys = Object.keys(MODULES) as AdjustableKey[];
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="space-y-4">
      <div className="relative max-h-[32rem] overflow-auto rounded-xl border">
        <table className="w-full min-w-[34rem] border-separate border-spacing-0 text-sm sm:min-w-[42rem]">
          <thead>
            <tr>
              <th scope="col" className="sticky top-0 left-0 z-20 w-36 border-b bg-card p-2 text-left font-semibold sm:w-auto">Module</th>
              {ADJUSTABLE_ROLES.map((r) => <th key={r} scope="col" className="sticky top-0 z-10 w-20 border-b bg-card p-2 text-center text-xs font-semibold sm:w-24">{ROLE_LABEL[r]}</th>)}
            </tr>
          </thead>
          {MODULE_GROUPS.map((group) => (
            <tbody key={group}>
              <tr><th scope="colgroup" colSpan={ADJUSTABLE_ROLES.length + 1} className="bg-muted p-2 text-left text-xs font-semibold tracking-wide uppercase">{group}</th></tr>
              {keys.filter((k) => MODULES[k].group === group).map((key) => (
                <tr key={key}>
                  <th scope="row" className="sticky left-0 border-b bg-card p-2 text-left font-normal">
                    <span className="block font-semibold">{MODULES[key].label}</span>
                    <span className="hidden max-w-56 text-xs text-neutral-500 sm:block">{MODULES[key].hint}</span>
                  </th>
                  {ADJUSTABLE_ROLES.map((role) => (
                    <td key={role} className="border-b p-0 text-center">
                      <label className="flex min-h-12 cursor-pointer items-center justify-center has-checked:bg-accent">
                        <input type="checkbox" name={`${role}:${key}`} defaultChecked={roleCan(role, key, changes)} aria-label={`${ROLE_LABEL[role]} can open ${MODULES[key].label}`} className="size-4 accent-[#c4531a]" />
                      </label>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </div>
      <p className="text-xs text-neutral-500">
        Admins can open everything. Dashboard, today&apos;s plan, notifications, attendance, leave, holidays, documents, reports and own payslips stay open to everyone.
        A switch decides whether a role can open a module; what they can change inside still follows the role.
      </p>
      <Feedback state={state} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save access"}</Button>
        <Button type="submit" variant="outline" formAction={resetModuleAccess} disabled={pending}>Back to standard access</Button>
      </div>
    </form>
  );
}

export function RoleRow({ employeeId, name, detail, role, self }: { employeeId: string; name: string; detail: string; role: Role; self: boolean }) {
  const [state, action, pending] = useActionState(bound(setUserRole, employeeId), undefined);
  return (
    <li className="py-2.5">
      <form action={action} onReset={(e) => e.preventDefault()} className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <span className="min-w-0 flex-1 basis-48">
          <span className="block truncate font-semibold">{name}</span>
          <span className="block truncate text-xs text-neutral-500">{detail}</span>
        </span>
        {self ? (
          <span className="text-neutral-500">{ROLE_LABEL[role]} (you)</span>
        ) : (
          <span className="flex items-center gap-2">
            <select key={role} name="role" defaultValue={role} aria-label={`Role of ${name}`} className={cn(selectClass, "w-44")}>
              {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
            </select>
            <Button type="submit" size="sm" variant="outline" disabled={pending}>Save</Button>
          </span>
        )}
        {(state?.error || state?.ok) && <span className="w-full text-right"><Feedback state={state} /></span>}
      </form>
    </li>
  );
}
