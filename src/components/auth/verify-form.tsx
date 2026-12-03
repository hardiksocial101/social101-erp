"use client";

import { useActionState, useState } from "react";
import { logout, verifyCode } from "@/app/actions/auth";
import { CodeInput } from "@/components/auth/code-input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

export function VerifyForm() {
  const [state, action, pending] = useActionState(verifyCode, undefined);
  const [recovery, setRecovery] = useState(false);

  return (
    <div className="space-y-5">
      <form action={action} className="space-y-5">
        <div className="space-y-2">
          <Label htmlFor="code">{recovery ? "Recovery code" : "6-digit code"}</Label>
          <CodeInput key={String(recovery)} inputMode={recovery ? "text" : "numeric"} placeholder={recovery ? "abcde-fghjk" : "123456"} />
        </div>
        {state?.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
        <Button type="submit" size="lg" disabled={pending} className="w-full">
          {pending ? "Checking…" : "Verify and sign in"}
        </Button>
      </form>
      <div className="flex flex-wrap justify-between gap-2 text-sm">
        <button type="button" onClick={() => setRecovery(!recovery)} className="cursor-pointer font-semibold text-primary hover:underline">
          {recovery ? "Use my authenticator app" : "Lost your phone? Use a recovery code"}
        </button>
        <form action={logout}>
          <button type="submit" className="cursor-pointer text-neutral-500 hover:underline">
            Start again
          </button>
        </form>
      </div>
    </div>
  );
}
