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
  CalendarRange,
  ClipboardList,
  Bell,
  Wallet,
  FileCheck2,
  Gauge,
  Inbox,
  Camera,
  Megaphone,
  AlarmClock,
  Receipt,
  LifeBuoy,
  Lightbulb,
  Sparkles,
  UserPlus,
  CalendarClock,
  CalendarOff,
  ChartColumn,
  Contact,
  Grid3x3,
  Banknote,
  Download,
  HandCoins,
  GraduationCap,
  Link2,
  Trophy,
  Target,
  Send,
  Settings,
  FileText,
  TrendingUp,
  RefreshCw,
  Scale,
  Laptop,
  Home,
  type LucideIcon,
} from "lucide-react";
import { ChatUnreadBadge, NotificationBadge } from "@/components/chat/unread-badge";
import type { ModuleKey } from "@/lib/modules";
import type { Role } from "@/lib/session";
import { cn } from "@/lib/utils";

type Item = { href: string; label: string; icon: LucideIcon; module?: ModuleKey; roles?: Role[] };

// An entry shows when its module is open to the role. Entries without one are everyone's.
const navGroups: { title: string | null; items: Item[] }[] = [
  {
    title: null,
    items: [
      { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { href: "/today-plan", label: "Today's plan", icon: ClipboardList },
      { href: "/chat", label: "Chat", icon: MessagesSquare, module: "chat" },
      { href: "/notifications", label: "Notifications", icon: Bell },
      { href: "/calendar", label: "Calendar", icon: CalendarClock, module: "calendar" },
      { href: "/reminders", label: "Reminders", icon: AlarmClock, module: "reminders" },
    ],
  },
  { title: "Management", items: [{ href: "/allocation", label: "Client allocation", icon: Grid3x3, module: "allocation" }] },
  {
    title: "Sales",
    items: [
      { href: "/crm", label: "Leads", icon: Contact, module: "leads" },
      { href: "/crm/reports", label: "Sales reports", icon: ChartColumn, module: "leads" },
    ],
  },
  {
    title: "Work",
    items: [
      { href: "/tasks", label: "My tasks", icon: ListChecks, module: "tasks" },
      { href: "/projects", label: "Projects", icon: FolderKanban, module: "projects" },
      { href: "/workload", label: "Workload", icon: Scale, module: "workload" },
      { href: "/clients", label: "Clients", icon: Briefcase, module: "clients" },
      { href: "/deliverables", label: "Deliverables", icon: Gauge, module: "deliverables" },
      { href: "/content", label: "Content", icon: CalendarRange, module: "content" },
      { href: "/requests", label: "Requests", icon: Inbox, module: "requests" },
      { href: "/shoots", label: "Shoots", icon: Camera, module: "shoots" },
      { href: "/ads", label: "Ads desk", icon: Megaphone, module: "ads" },
      { href: "/ideas", label: "Ideaboard", icon: Lightbulb, module: "ideas" },
      { href: "/festivals", label: "Festivals & days", icon: Sparkles, module: "festivals" },
      { href: "/client-reports", label: "Client reports", icon: Send, module: "client-reports" },
    ],
  },
  {
    title: "People",
    items: [
      { href: "/employees", label: "Employees", icon: Users, module: "employees" },
      { href: "/attendance", label: "Attendance", icon: Clock },
      { href: "/leave", label: "Leave", icon: CalendarDays },
      { href: "/wfh", label: "Work from home", icon: Home },
      { href: "/availability", label: "Who's away", icon: CalendarOff, module: "availability" },
      { href: "/holidays", label: "Holidays", icon: PartyPopper },
      { href: "/documents", label: "Documents", icon: FileCheck2 },
      { href: "/learning", label: "Learning", icon: GraduationCap, module: "learning" },
      { href: "/assets", label: "Company assets", icon: Laptop, module: "assets" },
      { href: "/resources", label: "Team links", icon: Link2, module: "resources" },
      { href: "/appraisals", label: "Appraisals", icon: Trophy, module: "appraisals" },
      { href: "/support", label: "Support", icon: LifeBuoy, module: "support" },
    ],
  },
  {
    title: "Money",
    items: [
      { href: "/payroll", label: "Payroll & payslips", icon: Wallet },
      { href: "/reimbursements", label: "Reimbursements", icon: Receipt, module: "reimbursements" },
      { href: "/payments", label: "Vendor payments", icon: HandCoins, module: "payments" },
      { href: "/cash", label: "Cash register", icon: Banknote, module: "finance" },
      { href: "/tally", label: "Tally sync", icon: RefreshCw, module: "finance" },
    ],
  },
  {
    title: "Insights",
    items: [
      { href: "/kpis", label: "KPIs", icon: Target, module: "kpis" },
      { href: "/reports", label: "Reports", icon: FileText },
      { href: "/exports", label: "Downloads", icon: Download, module: "exports" },
      { href: "/productivity", label: "Productivity", icon: TrendingUp, module: "productivity" },
    ],
  },
  {
    title: "Admin",
    items: [
      { href: "/hiring", label: "Hiring", icon: UserPlus, module: "hiring" },
      { href: "/settings", label: "Settings", icon: Settings, roles: ["ADMIN", "HR"] },
    ],
  },
];

export type NavAccess = { role: Role; modules: ModuleKey[] };

const itemClass = "group flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-all duration-200";
const groupTitleClass = "px-3 pb-1.5 text-[0.65rem] font-semibold tracking-[0.18em] text-sidebar-foreground/55 uppercase";

export function SidebarNav({ onNavigate, access }: { onNavigate?: () => void; access: NavAccess }) {
  const pathname = usePathname();
  const visible = navGroups
    .map((g) => ({ ...g, items: g.items.filter((i) => (!i.module || access.modules.includes(i.module)) && (!i.roles || i.roles.includes(access.role))) }))
    .filter((g) => g.items.length);

  return (
    <nav className="flex flex-1 flex-col gap-5 overflow-y-auto px-3 py-2">
      {visible.map((group) => (
        <div key={group.title ?? "home"} className="flex flex-col gap-0.5">
          {group.title && <p className={groupTitleClass}>{group.title}</p>}
          {group.items.map(({ href, label, icon: Icon }) => {
            const isActive = pathname === href || (pathname.startsWith(`${href}/`) && !(href === "/crm" && pathname.startsWith("/crm/reports")));
            return (
              <Link
                key={href}
                href={href}
                onClick={onNavigate}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  itemClass,
                  isActive
                    ? "bg-sidebar-accent text-sidebar-accent-foreground"
                    : "text-sidebar-foreground hover:translate-x-0.5 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                )}
              >
                <Icon className={cn("size-4 transition-colors", isActive && "text-[#ef611b]")} />
                {label}
                {href === "/chat" && <ChatUnreadBadge />}
                {href === "/notifications" && <NotificationBadge />}
                {isActive && href !== "/chat" && href !== "/notifications" && <span className="ml-auto size-1.5 rounded-full bg-[#ef611b]" />}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
