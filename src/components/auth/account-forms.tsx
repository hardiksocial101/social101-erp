"use client";

import { useActionState } from "react";
import { changePassword, regenerateBackupCodes, replaceAuthenticator } from "@/app/actions/account";
import { BackupCodes } from "@/components/auth/backup-codes";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

function Field({ id, label, ...props }: React.ComponentProps<"input"> & { id: string; label: string }) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} required {...props} />
    </div>
  );
}

export function AccountForms({ codesLeft }: { codesLeft: number }) {
  const [password, passwordAction, savingPassword] = useActionState(changePassword, undefined);
  const [codes, codesAction, makingCodes] = useActionState(regenerateBackupCodes, undefined);
  const [phone, phoneAction, moving] = useActionState(replaceAuthenticator, undefined);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Change password</CardTitle>
        </CardHeader>
        <CardContent>
          <form action={passwordAction} className="space-y-4">
            <Field id="pw-current" label="Current password" name="current" type="password" autoComplete="current-password" />
            <Field id="pw-new" label="New password" name="password" type="password" autoComplete="new-password" minLength={10} />
            <Field id="pw-confirm" label="Repeat new password" name="confirm" type="password" autoComplete="new-password" />
            {password?.error && <p role="alert" className="text-sm text-destructive">{password.error}</p>}
            {password?.ok && <p role="status" className="text-sm text-success">Password changed. Your other devices have been signed out.</p>}
            <Button type="submit" disabled={savingPassword}>
              {savingPassword ? "Saving…" : "Change password"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Recovery codes</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-neutral-500">{codesLeft} unused. Creating new codes cancels the old ones.</p>
          {codes?.backupCodes && <BackupCodes codes={codes.backupCodes} />}
          <form action={codesAction} className="space-y-4">
            <Field id="codes-current" label="Current password" name="current" type="password" autoComplete="current-password" />
            {codes?.error && <p role="alert" className="text-sm text-destructive">{codes.error}</p>}
            <Button type="submit" variant="outline" disabled={makingCodes}>
              Create new codes
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>New phone</CardTitle>
        </CardHeader>
        <CardContent>
          <form action={phoneAction} className="space-y-4">
            <p className="text-sm text-neutral-500">You&apos;ll be signed out and asked to scan a new code.</p>
            <Field id="phone-current" label="Current password" name="current" type="password" autoComplete="current-password" />
            <Field id="phone-code" label="Code from your current authenticator" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={8} />
            {phone?.error && <p role="alert" className="text-sm text-destructive">{phone.error}</p>}
            <Button type="submit" variant="outline" disabled={moving}>
              Set up a new phone
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
