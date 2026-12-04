"use client";

import { useActionState } from "react";
import { createTallyKey, linkLedgers } from "@/app/actions/tally";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function TallyKey({ exists }: { exists: boolean }) {
  const [state, action, pending] = useActionState(createTallyKey, undefined);
  return (
    <form action={action} className="space-y-2">
      <Button type="submit" variant="outline" disabled={pending}>{pending ? "Creating…" : exists || state?.key ? "Replace the key" : "Create connector key"}</Button>
      {state?.key && (
        <div role="status" className="space-y-1 text-sm">
          <p className="font-semibold">Copy this into social101-key.txt now. It won&apos;t be shown again.</p>
          <p className="rounded-xl border bg-muted p-3 font-mono text-xs break-all select-all">{state.key}</p>
        </div>
      )}
    </form>
  );
}

export function LedgerLinks({ clients, names }: { clients: { id: string; name: string; ledger: string }[]; names: string[] }) {
  const [state, action, pending] = useActionState(linkLedgers, undefined);
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="space-y-3">
      <datalist id="tally-ledgers">{names.map((n) => <option key={n} value={n} />)}</datalist>
      <ul className="divide-y">
        {clients.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
            <label htmlFor={`ledger_${c.id}`} className="min-w-0 flex-1 basis-40 font-semibold break-words">{c.name}</label>
            <Input id={`ledger_${c.id}`} name={`ledger_${c.id}`} list="tally-ledgers" defaultValue={c.ledger} maxLength={150} placeholder="Ledger name in Tally" className="w-full sm:w-72" />
          </li>
        ))}
      </ul>
      {state?.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
      {state?.ok && <p role="status" className="text-sm text-success">{state.message}</p>}
      <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save links"}</Button>
    </form>
  );
}
