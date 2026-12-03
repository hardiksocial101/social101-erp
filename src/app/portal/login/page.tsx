import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/brand/auth-shell";
import { PortalLoginForm } from "@/components/portal/forms";
import { currentClientUser } from "@/lib/portal-session";

export const metadata: Metadata = { title: "Client sign in · Social101", robots: { index: false } };

export default async function PortalLoginPage() {
  if (await currentClientUser()) redirect("/portal");
  return (
    <AuthShell title="Client portal" subtitle="Your invoices, payments, ledger and the work behind them.">
      <PortalLoginForm />
    </AuthShell>
  );
}
