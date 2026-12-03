"use client";

import { useActionState } from "react";
import { setupFirstAdmin } from "@/app/actions/setup";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const FIELDS = [
  { name: "token", label: "Setup code", type: "password", autoComplete: "off" },
  { name: "firstName", label: "First name", type: "text", autoComplete: "given-name" },
  { name: "lastName", label: "Last name", type: "text", autoComplete: "family-name" },
  { name: "email", label: "Email", type: "email", autoComplete: "email" },
  { name: "password", label: "Password (12 characters or more)", type: "password", autoComplete: "new-password" },
  { name: "confirm", label: "Repeat password", type: "password", autoComplete: "new-password" },
];

export function SetupForm() {
  const [state, action, pending] = useActionState(setupFirstAdmin, undefined);

  return (
    // onReset keeps what was typed when the server returns an error.
    <form action={action} onReset={(e) => e.preventDefault()} className="space-y-4">
      {FIELDS.map((f) => (
        <div key={f.name} className="space-y-2">
          <Label htmlFor={f.name}>{f.label}</Label>
          <Input id={f.name} name={f.name} type={f.type} autoComplete={f.autoComplete} required />
        </div>
      ))}
      {state?.error && <p className="text-sm text-destructive">{state.error}</p>}
      <Button type="submit" disabled={pending} className="w-full">
        {pending ? "Setting up…" : "Create admin account"}
      </Button>
    </form>
  );
}
