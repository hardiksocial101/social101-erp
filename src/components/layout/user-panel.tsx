import Link from "next/link";
import { LogOut } from "lucide-react";
import { logout } from "@/app/actions/auth";
import type { SessionPayload } from "@/lib/session";
import { humanize } from "@/lib/utils";

function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

/** Who is signed in, with the way out. Sits at the foot of the sidebar. */
export function UserPanel({ session }: { session: SessionPayload }) {
  return (
    <div className="m-3 flex items-center gap-3 rounded-2xl border border-sidebar-border bg-sidebar-accent p-3">
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-sidebar-primary text-xs font-bold text-sidebar-primary-foreground">
        {initials(session.name)}
      </span>
      <Link href="/account" title="My account" className="min-w-0 flex-1 rounded-lg hover:underline">
        <p className="truncate text-sm font-semibold text-sidebar-accent-foreground">{session.name}</p>
        <p className="text-xs text-sidebar-foreground">{session.role === "HR" ? "HR" : humanize(session.role)} · My account</p>
      </Link>
      <form action={logout}>
        <button
          type="submit"
          aria-label="Log out"
          title="Log out"
          className="grid size-8 cursor-pointer place-items-center rounded-full text-sidebar-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:outline-2 focus-visible:outline-sidebar-ring"
        >
          <LogOut className="size-4" />
        </button>
      </form>
    </div>
  );
}
