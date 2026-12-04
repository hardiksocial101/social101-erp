import Link from "next/link";
import { cn } from "@/lib/utils";

export const selectClass = "h-10 w-full cursor-pointer rounded-xl border border-input bg-card px-3 text-sm";

const TABS = [
  ["", "Hub"],
  ["/onboarding", "Onboarding"],
  ["/team", "Team"],
  ["/targets", "Deliverables"],
  ["/kpis", "KPIs"],
  ["/brand", "Brand kit"],
  ["/web", "Websites"],
  ["/seo", "SEO"],
  ["/ads", "Ads"],
  ["/billing", "Billing"],
  ["/logins", "Logins"],
] as const;

export function ClientHeader({ clientId, name, active }: { clientId: string; name: string; active: (typeof TABS)[number][0] }) {
  return (
    <div className="space-y-4">
      <div>
        <Link href="/clients" className="eyebrow hover:underline">Clients</Link>
        <h1 className="page-title mt-1 break-words">{name}</h1>
      </div>
      <nav className="flex flex-wrap gap-2">
        {TABS.map(([path, label]) => (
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

export function ProgressBar({ done, total }: { done: number; total: number }) {
  const pct = Math.min(Math.round((done / total) * 100), 100);
  return (
    <div className="h-1.5 rounded-full bg-neutral-100">
      <div className={cn("h-1.5 rounded-full", pct >= 100 ? "bg-success" : "bg-primary")} style={{ width: `${pct}%` }} />
    </div>
  );
}
