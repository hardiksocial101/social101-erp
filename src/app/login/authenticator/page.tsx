import { redirect } from "next/navigation";
import QRCode from "qrcode";
import { AuthenticatorSetup } from "@/components/auth/authenticator-setup";
import { AuthShell } from "@/components/brand/auth-shell";
import { pendingAccount } from "@/lib/pending-login";
import { openSecret } from "@/lib/vault";
import { otpauthUrl } from "@/lib/totp";

export default async function AuthenticatorPage() {
  const current = await pendingAccount();
  if (!current) redirect("/login");
  const { user, pending } = current;
  // Already set up: only someone who has just proved a code may stay here, to see their recovery codes.
  if (user.totpEnabledAt && !pending.verified) redirect("/login/verify");

  const secret = !user.totpEnabledAt && user.totpPendingSecret ? openSecret(user.totpPendingSecret) : null;
  if (!user.totpEnabledAt && !secret) redirect("/login");
  const qr = secret ? await QRCode.toDataURL(otpauthUrl(secret, user.email), { margin: 1, width: 380 }) : null;

  return (
    <AuthShell title="Secure your account" subtitle="A one-time setup: sign-in will need a code from your phone.">
      <AuthenticatorSetup qr={qr} secret={secret} />
    </AuthShell>
  );
}
