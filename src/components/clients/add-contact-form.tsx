"use client";

import { useActionState } from "react";
import { addClientContact } from "@/app/actions/clients";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { bound } from "@/lib/bound-action";

export function AddContactForm({ clientId }: { clientId: string }) {
  const [state, formAction, pending] = useActionState(bound(addClientContact, clientId), undefined);

  return (
    <form action={formAction} className="space-y-2">
      <div className="grid grid-cols-2 gap-2">
        <Input name="name" placeholder="Name" required />
        <Input name="role" placeholder="Role" />
        <Input name="email" type="email" placeholder="Email" />
        <Input name="phone" placeholder="Phone" />
      </div>
      {state?.error && <p className="text-sm text-destructive">{state.error}</p>}
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? "Adding…" : "Add contact"}
      </Button>
    </form>
  );
}
