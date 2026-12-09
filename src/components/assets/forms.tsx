"use client";

import { useActionState, useRef } from "react";
import { allocateAsset, cancelAssetRequest, createAsset, decideAssetRequest, requestAsset, returnAsset, updateAsset } from "@/app/actions/assets";
import { selectClass } from "@/components/agency/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ASSET_CATEGORIES, CONDITIONS, MANUAL_STATUS, statusLabel } from "@/lib/assets";
import { bound } from "@/lib/bound-action";
import { cn } from "@/lib/utils";

type Result = { error?: string; ok?: boolean } | undefined;

function Message({ state, done }: { state: Result; done: string }) {
  if (state?.error) return <p role="alert" className="text-sm text-destructive">{state.error}</p>;
  if (state?.ok) return <p role="status" className="text-sm text-success">{done}</p>;
  return null;
}

const Field = ({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) => (
  <div className={cn("space-y-1.5", className)}>
    <Label>{label}</Label>
    {children}
  </div>
);

const conditionOptions = Object.entries(CONDITIONS).map(([value, label]) => (
  <option key={value} value={value}>
    {label}
  </option>
));

type Defaults = { name?: string; category?: string; serial?: string | null; notes?: string | null; purchasedOn?: string; condition?: string; status?: string };

/** Adding an item, or editing one when `assetId` is given. */
export function AssetForm({ assetId, defaults = {} }: { assetId?: string; defaults?: Defaults }) {
  const ref = useRef<HTMLFormElement>(null);
  const [state, formAction, pending] = useActionState(async (prev: Result, fd: FormData) => {
    const result = assetId ? await updateAsset(assetId, prev, fd) : await createAsset(prev, fd);
    if (result?.ok && !assetId) ref.current?.reset();
    return result;
  }, undefined);
  return (
    <form ref={ref} action={formAction} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-3">
        {!assetId && (
          <Field label="Tag on the item">
            <Input name="tag" placeholder="CAM-004" required />
          </Field>
        )}
        <Field label="Name" className={assetId ? "sm:col-span-2" : undefined}>
          <Input name="name" defaultValue={defaults.name} placeholder="Sony A7 III body" required />
        </Field>
        <Field label="Type">
          <select name="category" defaultValue={defaults.category ?? "OTHER"} className={selectClass}>
            {Object.entries(ASSET_CATEGORIES).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </Field>
        <Field label="Serial number">
          <Input name="serial" defaultValue={defaults.serial ?? ""} />
        </Field>
        <Field label="Bought on">
          <Input name="purchasedOn" type="date" defaultValue={defaults.purchasedOn} />
        </Field>
        <Field label="Condition">
          <select name="condition" defaultValue={defaults.condition ?? "NEW"} className={selectClass}>{conditionOptions}</select>
        </Field>
        {assetId && (
          <Field label="Status">
            <select name="status" defaultValue={defaults.status} className={selectClass}>
              {defaults.status === "ALLOCATED" && <option value="ALLOCATED">{statusLabel("ALLOCATED")}</option>}
              {MANUAL_STATUS.map((s) => (
                <option key={s} value={s} disabled={defaults.status === "ALLOCATED"}>{statusLabel(s)}</option>
              ))}
            </select>
          </Field>
        )}
        <Field label="Notes" className="sm:col-span-3">
          <Input name="notes" defaultValue={defaults.notes ?? ""} placeholder="Accessories included, where it is kept" />
        </Field>
      </div>
      <Message state={state} done={assetId ? "Saved." : "Added to the list."} />
      <Button type="submit" size="sm" disabled={pending}>{pending ? "Saving…" : assetId ? "Save" : "Add item"}</Button>
    </form>
  );
}

export function AllocateForm({ assetId, people, defaultPerson, defaultPurpose, defaultBack }: { assetId: string; people: { id: string; name: string }[]; defaultPerson?: string; defaultPurpose?: string; defaultBack?: string }) {
  const [state, formAction, pending] = useActionState(bound(allocateAsset, assetId), undefined);
  return (
    <form action={formAction} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Give to">
          <select name="employeeId" defaultValue={defaultPerson ?? ""} required className={selectClass}>
            <option value="" disabled>Choose a person</option>
            {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </Field>
        <Field label="Condition now">
          <select name="conditionOut" defaultValue="GOOD" className={selectClass}>{conditionOptions}</select>
        </Field>
        <Field label="For">
          <Input name="purpose" defaultValue={defaultPurpose} placeholder="Daily use, or the shoot it is for" />
        </Field>
        <Field label="Back by (optional)">
          <Input name="dueBackOn" type="date" defaultValue={defaultBack} />
        </Field>
      </div>
      <Message state={state} done="Handed over." />
      <Button type="submit" size="sm" disabled={pending}>{pending ? "Saving…" : "Hand over"}</Button>
    </form>
  );
}

export function ReturnForm({ allocationId }: { allocationId: string }) {
  const [state, formAction, pending] = useActionState(bound(returnAsset, allocationId), undefined);
  return (
    <form action={formAction} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-[12rem_1fr]">
        <Field label="Condition it came back in">
          <select name="conditionIn" defaultValue="GOOD" className={selectClass}>{conditionOptions}</select>
        </Field>
        <Field label="Note (damage, missing parts)">
          <Input name="returnNote" />
        </Field>
      </div>
      <Message state={state} done="Return recorded." />
      <Button type="submit" size="sm" disabled={pending}>{pending ? "Saving…" : "Record return"}</Button>
    </form>
  );
}

export function RequestForm({ assetId }: { assetId: string }) {
  const ref = useRef<HTMLFormElement>(null);
  const [state, formAction, pending] = useActionState(async (prev: Result, fd: FormData) => {
    const result = await requestAsset(assetId, prev, fd);
    if (result?.ok) ref.current?.reset();
    return result;
  }, undefined);
  return (
    <form ref={ref} action={formAction} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Needed from">
          <Input name="neededFrom" type="date" required />
        </Field>
        <Field label="Until (optional)">
          <Input name="neededUntil" type="date" />
        </Field>
        <Field label="What for?" className="sm:col-span-3">
          <Input name="purpose" placeholder="e.g. Bloom Skincare shoot on Friday" required />
        </Field>
      </div>
      <Message state={state} done="Request sent to HR." />
      <Button type="submit" size="sm" disabled={pending}>{pending ? "Sending…" : "Request this"}</Button>
    </form>
  );
}

/** HR hands the item to the person who asked, or declines. */
export function RequestDecision({ requestId, canHandOver }: { requestId: string; canHandOver: boolean }) {
  const [declined, decline, declining] = useActionState(bound(decideAssetRequest, requestId, false), undefined);
  const [accepted, accept, accepting] = useActionState(bound(decideAssetRequest, requestId, true), undefined);
  const error = declined?.error ?? accepted?.error;
  return (
    <div className="mt-2 space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <form action={accept}>
          <Button type="submit" size="sm" disabled={!canHandOver || accepting || declining}>Hand over now</Button>
        </form>
        <form action={decline} className="flex flex-wrap items-center gap-2">
          <Input name="note" placeholder="Reason, if declining" className="h-8 w-56" />
          <Button type="submit" size="sm" variant="outline" disabled={accepting || declining}>Decline</Button>
        </form>
      </div>
      {!canHandOver && <p className="text-xs text-neutral-500">It isn&apos;t back yet. Record its return, then hand it over.</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </div>
  );
}

export function CancelRequest({ requestId }: { requestId: string }) {
  return (
    <form action={bound(cancelAssetRequest, requestId)}>
      <Button type="submit" size="sm" variant="outline">Cancel request</Button>
    </form>
  );
}
