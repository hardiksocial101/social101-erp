"use client";

import { useActionState } from "react";
import { encryptData } from "@/app/actions/data-key";
import { Button } from "@/components/ui/button";

export function EncryptForm({ label }: { label: string }) {
  const [state, action, pending] = useActionState(encryptData, undefined);
  return (
    <form action={action} className="space-y-3 text-sm">
      <label className="flex cursor-pointer items-start gap-3 rounded-xl border p-3">
        <input type="checkbox" name="saved" className="mt-0.5 size-4 accent-[#c4531a]" />
        <span>I have saved a copy of DATA_KEY in a password manager, and I have a database backup from today.</span>
      </label>
      {state?.error && <p role="alert" className="text-destructive">{state.error}</p>}
      {state?.ok && <p role="status" className="text-success">{state.message}</p>}
      <Button type="submit" disabled={pending}>{pending ? "Working… don't close this page" : label}</Button>
    </form>
  );
}
