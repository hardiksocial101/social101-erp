"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  Clock,
  CalendarDays,
  PartyPopper,
  ListChecks,
  FolderKanban,
  Briefcase,
  MessagesSquare,
  ClipboardList,
  FileText,
  TrendingUp,
} from "lucide-react";
import { cn } from "@/lib/utils";

const navItems = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/today-plan", label: "Today's Plan", icon: ClipboardList },
  { href: "/tasks", label: "My Tasks", icon: ListChecks },
  { href: "/projects", label: "Projects", icon: FolderKanban },
  { href: "/clients", label: "Clients", icon: Briefcase },
  { href: "/reports", label: "Reports", icon: FileText },
  { href: "/productivity", label: "Productivity", icon: TrendingUp },
  { href: "/employees", label: "Employees", icon: Users },
  { href: "/attendance", label: "Attendance", icon: Clock },
  { href: "/leave", label: "Leave", icon: CalendarDays },
  { href: "/holidays", label: "Holidays", icon: PartyPopper },
] as const;

const comingSoonItems = [
  { label: "Chat", icon: MessagesSquare },
] as const;

export function SidebarNav() {
  const pathname = usePathname();

  return (
    <nav className="flex flex-1 flex-col gap-1 p-3">
      {navItems.map(({ href, label, icon: Icon }) => {
        const isActive = pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            className={cn(
              "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
              isActive
                ? "bg-neutral-900 text-white"
                : "text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
            )}
          >
            <Icon className="h-4 w-4" />
            {label}
          </Link>
        );
      })}

      <div className="mt-4 border-t border-neutral-200 pt-4">
        <p className="px-3 pb-1 text-xs font-semibold uppercase tracking-wide text-neutral-400">
          Coming soon
        </p>
        {comingSoonItems.map(({ label, icon: Icon }) => (
          <div
            key={label}
            className="flex cursor-not-allowed items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-neutral-400"
          >
            <Icon className="h-4 w-4" />
            {label}
          </div>
        ))}
      </div>
    </nav>
  );
}
