"use client";

import { useActionState } from "react";
import { decideVendorRequest, payVendorRequest, voidCashEntry } from "@/app/actions/finance";
import { selectClass } from "@/components/agency/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PAY_MODE_OPTIONS } from "@/components/finance/modes";
import { cn } from "@/lib/utils";
import { bound } from "@/lib/bound-action";

export function VendorActions({ id, kind, status, today }: { id: string; kind: string; status: string; today: string }) {
  const [decided, decide, deciding] = useActionState(bound(decideVendorRequest, id), undefined);
  const [paid, pay, paying] = useActionState(bound(payVendorRequest, id), undefined);
  return (
    <div className="space-y-3 border-t pt-3">
      <form action={decide} onReset={(e) => e.preventDefault()} className="flex flex-wrap gap-2">
        <Input name="note" aria-label="Note" placeholder="Note (needed to decline)" className="w-60" />
        {kind === "PAYMENT" && status === "PENDING" && <Button type="submit" size="sm" name="decision" value="approve" disabled={deciding}>Approve</Button>}
        {kind === "REMINDER" && <Button type="submit" size="sm" name="decision" value="done" disabled={deciding}>Mark done</Button>}
        <Button type="submit" size="sm" variant="ghost" name="decision" value="reject" disabled={deciding}>Decline</Button>
      </form>
      {kind === "PAYMENT" && (
        <form action={pay} onReset={(e) => e.preventDefault()} className="flex flex-wrap items-center gap-2">
          <select name="paidMode" aria-label="Paid by" className={cn(selectClass, "w-40")}>{PAY_MODE_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          <Input name="paidOn" type="date" aria-label="Paid on" defaultValue={today} max={today} required className="w-40" />
          <Input name="paidReference" aria-label="Reference" placeholder="Reference no." className="w-40" />
          <Button type="submit" size="sm" variant="outline" disabled={paying}>Mark as paid</Button>
        </form>
      )}
      {(decided?.error || paid?.error) && <p role="alert" className="text-sm text-destructive">{decided?.error ?? paid?.error}</p>}
    </div>
  );
}

export function VoidEntry({ id }: { id: string }) {
  const [state, action, pending] = useActionState(bound(voidCashEntry, id), undefined);
  return (
    <details className="text-xs">
      <summary className="cursor-pointer text-neutral-500">Void</summary>
      <form action={action} onReset={(e) => e.preventDefault()} className="mt-2 flex flex-col gap-2">
        <Input name="reason" required aria-label="Reason for voiding" placeholder="Reason" className="w-44" />
        <Button type="submit" size="xs" variant="destructive" disabled={pending}>Void entry</Button>
        {state?.error && <p role="alert" className="text-destructive">{state.error}</p>}
      </form>
    </details>
  );
}
