import Link from "next/link";
import { allowedModules } from "@/lib/access";
import { verifySession } from "@/lib/dal";
import type { ModuleKey } from "@/lib/modules";
import { cn } from "@/lib/utils";

const TABS = [
  ["", "Hub", "clients"],
  ["/onboarding", "Onboarding", "clients"],
  ["/team", "Team", "clients"],
  ["/targets", "Deliverables", "deliverables"],
  ["/kpis", "KPIs", "kpis"],
  ["/brand", "Brand kit", "clients"],
  ["/web", "Websites", "clients"],
  ["/seo", "SEO", "clients"],
  ["/ads", "Ads", "ads"],
  ["/billing", "Billing", "finance"],
  ["/logins", "Logins", "clients"],
] as const satisfies readonly (readonly [string, string, ModuleKey])[];

export async function ClientHeader({ clientId, name, active }: { clientId: string; name: string; active: (typeof TABS)[number][0] }) {
  const allowed = await allowedModules((await verifySession()).role);
  return (
    <div className="space-y-4">
      <div>
        <Link href="/clients" className="eyebrow hover:underline">Clients</Link>
        <h1 className="page-title mt-1 break-words">{name}</h1>
      </div>
      <nav className="flex flex-wrap gap-2">
        {TABS.filter(([, , module]) => allowed.includes(module)).map(([path, label]) => (
          <Link
            key={label}
            href={`/clients/${clientId}${path}`}
            aria-current={active === path ? "page" : undefined}
            className={cn("rounded-full border px-3.5 py-1.5 text-xs font-medium", active === path ? "border-primary bg-primary text-primary-foreground" : "border-input bg-card hover:bg-accent")}
          >
            {label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
