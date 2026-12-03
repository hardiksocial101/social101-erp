"use client";

import { useActionState } from "react";
import { confirmAuthenticator, finishSignIn } from "@/app/actions/auth";
import { BackupCodes } from "@/components/auth/backup-codes";
import { CodeInput } from "@/components/auth/code-input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

export function AuthenticatorSetup({ qr, secret }: { qr: string | null; secret: string | null }) {
  const [state, action, pending] = useActionState(confirmAuthenticator, undefined);

  // Once confirmed, show the recovery codes. `qr` is null if the page was reloaded after confirming.
  if (state?.backupCodes || !qr) {
    return (
      <div className="space-y-5">
        {state?.backupCodes ? (
          <BackupCodes codes={state.backupCodes} />
        ) : (
          <p className="text-sm text-neutral-600">Your authenticator is set up. You can create new recovery codes under My account.</p>
        )}
        <form action={finishSignIn}>
          <Button type="submit" size="lg" className="w-full">
            I&apos;ve saved them, continue
          </Button>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <ol className="list-decimal space-y-1 pl-4 text-sm text-neutral-600">
        <li>Install Google Authenticator or Microsoft Authenticator on your phone.</li>
        <li>In the app, tap + and scan this code.</li>
        <li>Enter the 6-digit number it shows.</li>
      </ol>
      <div className="flex justify-center rounded-2xl border bg-white p-3">
        {/* Generated on our own server; the secret never goes to an outside QR service. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={qr} alt="QR code for your authenticator app" width={190} height={190} />
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer font-semibold text-primary">Can&apos;t scan? Enter the key by hand</summary>
        <p className="mt-2 font-mono text-xs break-all">{secret?.match(/.{1,4}/g)?.join(" ")}</p>
      </details>
      <form action={action} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="code">Code from the app</Label>
          <CodeInput inputMode="numeric" />
        </div>
        {state?.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
        <Button type="submit" size="lg" disabled={pending} className="w-full">
          {pending ? "Checking…" : "Turn on two-step sign-in"}
        </Button>
      </form>
    </div>
  );
}
