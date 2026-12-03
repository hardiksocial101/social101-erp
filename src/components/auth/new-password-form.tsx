"use client";

import { useActionState } from "react";
import { chooseNewPassword } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function NewPasswordForm() {
  const [state, action, pending] = useActionState(chooseNewPassword, undefined);

  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="space-y-5">
      <div className="space-y-2">
        <Label htmlFor="password">New password</Label>
        <Input id="password" name="password" type="password" autoComplete="new-password" required minLength={10} className="h-11" />
      </div>
      <div className="space-y-2">
        <Label htmlFor="confirm">Repeat it</Label>
        <Input id="confirm" name="confirm" type="password" autoComplete="new-password" required className="h-11" />
      </div>
      {state?.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
      <Button type="submit" size="lg" disabled={pending} className="w-full">
        {pending ? "Saving…" : "Save and sign in"}
      </Button>
    </form>
  );
}
