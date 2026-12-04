"use client";

import { useActionState, useState, useTransition } from "react";
import { Copy, Eye, Minus, Plus } from "lucide-react";
import { addCredential, addTarget, deleteCredential, recordProgress, revealCredential, saveOnboarding, saveServices, saveTeam, type AgencyState } from "@/app/actions/agency";
import { selectClass } from "@/components/agency/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { DeliverableKind, JOB_LABEL, KIND_LABEL, Service, SERVICE_LABEL, CLIENT_ROLES } from "@/lib/agency";

function Feedback({ state }: { state: AgencyState }) {
  if (state?.error) return <p role="alert" className="text-sm text-destructive">{state.error}</p>;
  if (state?.ok) return <p role="status" className="text-sm text-success">Saved.</p>;
  return null;
}

function Field({ name, label, area, ...props }: React.ComponentProps<"input"> & { name: string; label: string; area?: boolean }) {
  return (
    <div className="space-y-2">
      <Label htmlFor={name}>{label}</Label>
      {area ? <Textarea id={name} name={name} rows={4} defaultValue={props.defaultValue as string} /> : <Input id={name} name={name} {...props} />}
    </div>
  );
}

type Onboarding = Record<"legalName" | "gstin" | "billingEmail" | "billingAddress" | "monthlyFee" | "billingTerms" | "driveFolderUrl" | "brief" | "goals", string>;

export function OnboardingForm({ clientId, values, billing }: { clientId: string; values: Onboarding; billing: boolean }) {
  const [state, action, pending] = useActionState(saveOnboarding.bind(null, clientId), undefined);
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="space-y-4">
      <Field name="brief" label="Company brief" area defaultValue={values.brief} />
      <Field name="goals" label="Overall goals and objectives" area defaultValue={values.goals} />
      <Field name="driveFolderUrl" label="Main Google Drive folder link" placeholder="https://drive.google.com/…" defaultValue={values.driveFolderUrl} />
      {billing ? (
        <fieldset className="space-y-4 border-t pt-4">
          <legend className="text-sm font-semibold">Billing details</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field name="legalName" label="Legal name" defaultValue={values.legalName} />
            <Field name="gstin" label="GSTIN" defaultValue={values.gstin} />
            <Field name="billingEmail" label="Billing email" defaultValue={values.billingEmail} />
            <Field name="monthlyFee" label="Monthly fee (₹)" type="number" min={0} step="any" defaultValue={values.monthlyFee} />
          </div>
          <Field name="billingAddress" label="Billing address" area defaultValue={values.billingAddress} />
          <Field name="billingTerms" label="Payment terms" defaultValue={values.billingTerms} />
        </fieldset>
      ) : (
        // Kept empty so the server's validation sees every field.
        ["legalName", "gstin", "billingEmail", "billingAddress", "monthlyFee", "billingTerms"].map((n) => <input key={n} type="hidden" name={n} value="" />)
      )}
      <Feedback state={state} />
      <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save onboarding"}</Button>
    </form>
  );
}

export function ServicesForm({ clientId, values }: { clientId: string; values: Partial<Record<Service, { goals: string; objectives: string; driveUrl: string }>> }) {
  const [state, action, pending] = useActionState(saveServices.bind(null, clientId), undefined);
  const [chosen, setChosen] = useState<string[]>(Object.keys(values));
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="space-y-4">
      {Service.map((s) => (
        <fieldset key={s} className="rounded-xl border p-3 has-checked:border-primary/40">
          <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
            <input
              type="checkbox"
              name={`use_${s}`}
              checked={chosen.includes(s)}
              onChange={(e) => setChosen((c) => (e.target.checked ? [...c, s] : c.filter((x) => x !== s)))}
              className="size-4 accent-[#c4531a]"
            />
            {SERVICE_LABEL[s]}
          </label>
          {chosen.includes(s) && (
            <div className="mt-3 space-y-3">
              <Field name={`goals_${s}`} label="Goals" area defaultValue={values[s]?.goals} />
              <Field name={`objectives_${s}`} label="Objectives and targets" area defaultValue={values[s]?.objectives} />
              <Field name={`drive_${s}`} label="Drive folder for this service" placeholder="https://drive.google.com/…" defaultValue={values[s]?.driveUrl} />
            </div>
          )}
        </fieldset>
      ))}
      <Feedback state={state} />
      <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save services"}</Button>
    </form>
  );
}

type Person = { id: string; name: string; jobRole: string | null };

export function TeamForm({
  clientId,
  people,
  leaderId,
  allocated,
  canSetLeader,
}: {
  clientId: string;
  people: Person[];
  leaderId: string;
  allocated: { employeeId: string; jobRole: string }[];
  canSetLeader: boolean;
}) {
  const [state, action, pending] = useActionState(saveTeam.bind(null, clientId), undefined);
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="space-y-5">
      <div className="space-y-2">
        <Label htmlFor="teamLeaderId">Team leader (reviews all content, posts and reports)</Label>
        <select id="teamLeaderId" name="teamLeaderId" defaultValue={leaderId} disabled={!canSetLeader} className={selectClass}>
          <option value="">Not chosen</option>
          {people.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {CLIENT_ROLES.map((role) => {
          // People with this team role come first; anyone already allocated stays listed.
          const suited = people.filter((p) => p.jobRole === role || allocated.some((a) => a.jobRole === role && a.employeeId === p.id));
          return (
            <fieldset key={role} className="rounded-xl border p-3">
              <legend className="px-1 text-xs font-semibold">{JOB_LABEL[role]}</legend>
              {suited.length === 0 ? (
                <p className="text-xs text-neutral-500">No one has this team role yet. Set it on their employee record.</p>
              ) : (
                suited.map((p) => (
                  <label key={p.id} className="flex cursor-pointer items-center gap-2 py-0.5 text-sm">
                    <input type="checkbox" name={`role_${role}`} value={p.id} defaultChecked={allocated.some((a) => a.jobRole === role && a.employeeId === p.id)} className="size-4 accent-[#c4531a]" />
                    {p.name}
                  </label>
                ))
              )}
            </fieldset>
          );
        })}
      </div>
      <Feedback state={state} />
      <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save team"}</Button>
    </form>
  );
}

export function CredentialForm({ clientId, count }: { clientId: string; count: number }) {
  const [state, action, pending] = useActionState(addCredential.bind(null, clientId), undefined);
  return (
    // Remounts after a successful save, clearing the password field.
    <form action={action} key={count} onReset={(e) => e.preventDefault()} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field name="platform" label="Platform" required placeholder="Instagram" />
        <Field name="url" label="Login page (optional)" placeholder="https://…" />
        <Field name="username" label="Username or email" required autoComplete="off" />
        <Field name="password" label="Password" type="password" required autoComplete="new-password" />
      </div>
      <Feedback state={state} />
      <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save login"}</Button>
    </form>
  );
}

export function CredentialRow({ clientId, id, platform, username, url, editable }: { clientId: string; id: string; platform: string; username: string; url: string | null; editable: boolean }) {
  const [password, setPassword] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, start] = useTransition();
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
      <div className="min-w-0">
        <p className="font-semibold">
          {platform}
          {url && <a href={url} target="_blank" rel="noreferrer noopener" className="ml-2 text-xs text-primary hover:underline">Open</a>}
        </p>
        <p className="break-all text-neutral-500">{username}</p>
        <p className="font-mono text-xs break-all">{password ?? "••••••••"}</p>
        {note && <p className="text-xs text-neutral-500">{note}</p>}
      </div>
      <div className="flex gap-2">
        <Button
          size="sm"
          variant="outline"
          disabled={busy}
          onClick={() =>
            password
              ? setPassword(null)
              : start(async () => {
                  const result = await revealCredential(id);
                  if (result.password) setPassword(result.password);
                  else setNote(result.error ?? "Couldn't show it.");
                })
          }
        >
          <Eye /> {password ? "Hide" : "Reveal"}
        </Button>
        {password && (
          <Button size="sm" variant="outline" onClick={() => void navigator.clipboard.writeText(password).then(() => setNote("Copied."), () => setNote("Couldn't copy."))}>
            <Copy /> Copy
          </Button>
        )}
        {editable && (
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => window.confirm(`Delete the saved ${platform} login?`) && start(() => deleteCredential(clientId, id))}>
            Delete
          </Button>
        )}
      </div>
    </li>
  );
}

export function TargetForm({ clientId, count }: { clientId: string; count: number }) {
  const [state, action, pending] = useActionState(addTarget.bind(null, clientId), undefined);
  return (
    <form action={action} key={count} onReset={(e) => e.preventDefault()} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-[2fr_2fr_1fr]">
        <Field name="name" label="Deliverable" required placeholder="Instagram posts" />
        <div className="space-y-2">
          <Label htmlFor="kind">How it&apos;s counted</Label>
          <select id="kind" name="kind" className={selectClass}>
            {DeliverableKind.map((k) => (
              <option key={k} value={k}>{KIND_LABEL[k]}</option>
            ))}
          </select>
        </div>
        <Field name="monthly" label="Per month" type="number" min={1} required />
      </div>
      <Feedback state={state} />
      <Button type="submit" disabled={pending}>Add deliverable</Button>
    </form>
  );
}

export function ProgressButtons({ targetId }: { targetId: string }) {
  const [busy, start] = useTransition();
  return (
    <span className="inline-flex gap-1">
      <Button size="icon-xs" variant="outline" aria-label="One less" disabled={busy} onClick={() => start(() => recordProgress(targetId, -1))}><Minus /></Button>
      <Button size="icon-xs" variant="outline" aria-label="One more done" disabled={busy} onClick={() => start(() => recordProgress(targetId, 1))}><Plus /></Button>
    </span>
  );
}
