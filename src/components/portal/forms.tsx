"use client";

import { useActionState } from "react";
import { portalChangePassword, portalLogin } from "@/app/actions/portal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

function Field({ name, label, ...props }: React.ComponentProps<"input"> & { name: string; label: string }) {
  return (
    <div className="space-y-2">
      <Label htmlFor={name}>{label}</Label>
      <Input id={name} name={name} required className="h-11" {...props} />
    </div>
  );
}

export function PortalLoginForm() {
  const [state, action, pending] = useActionState(portalLogin, undefined);
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="space-y-5">
      <Field name="email" label="Email" type="email" autoComplete="email" />
      <Field name="password" label="Password" type="password" autoComplete="current-password" />
      {state?.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
      <Button type="submit" size="lg" disabled={pending} className="w-full">{pending ? "Signing in…" : "Sign in"}</Button>
    </form>
  );
}

export function PortalPasswordForm() {
  const [state, action, pending] = useActionState(portalChangePassword, undefined);
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="space-y-5">
      <Field name="current" label="Current password" type="password" autoComplete="current-password" />
      <Field name="password" label="New password (10 characters or more)" type="password" autoComplete="new-password" minLength={10} />
      <Field name="confirm" label="Repeat new password" type="password" autoComplete="new-password" />
      {state?.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
      <Button type="submit" size="lg" disabled={pending} className="w-full">{pending ? "Saving…" : "Save password"}</Button>
    </form>
  );
}
