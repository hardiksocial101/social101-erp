import { redirect } from "next/navigation";
import { AuthShell } from "@/components/brand/auth-shell";
import { PortalPasswordForm } from "@/components/portal/forms";
import { currentClientUser } from "@/lib/portal-session";

export default async function PortalPasswordPage() {
  const user = await currentClientUser();
  if (!user) redirect("/portal/login");
  return (
    <AuthShell title="Choose your password" subtitle={user.mustChangePassword ? "Replace the one we sent you." : "Change your password."}>
      <PortalPasswordForm />
    </AuthShell>
  );
}
