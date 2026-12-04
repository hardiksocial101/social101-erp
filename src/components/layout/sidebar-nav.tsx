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
} from "lucide-react";
import { ChatUnreadBadge, NotificationBadge } from "@/components/chat/unread-badge";
import { cn } from "@/lib/utils";

const navGroups = [
  {
    title: null,
    items: [
      { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { href: "/today-plan", label: "Today's plan", icon: ClipboardList },
      { href: "/chat", label: "Chat", icon: MessagesSquare },
      { href: "/notifications", label: "Notifications", icon: Bell },
      { href: "/calendar", label: "Calendar", icon: CalendarClock },
      { href: "/reminders", label: "Reminders", icon: AlarmClock },
    ],
  },
  {
    title: "Work",
    items: [
      { href: "/tasks", label: "My tasks", icon: ListChecks },
      { href: "/projects", label: "Projects", icon: FolderKanban },
      { href: "/clients", label: "Clients", icon: Briefcase },
      { href: "/deliverables", label: "Deliverables", icon: Gauge },
      { href: "/content", label: "Content", icon: CalendarRange },
      { href: "/requests", label: "Requests", icon: Inbox },
      { href: "/shoots", label: "Shoots", icon: Camera },
      { href: "/ads", label: "Ads desk", icon: Megaphone },
      { href: "/ideas", label: "Ideaboard", icon: Lightbulb },
      { href: "/festivals", label: "Festivals & days", icon: Sparkles },
      { href: "/client-reports", label: "Client reports", icon: Send },
    ],
  },
  {
    title: "People",
    items: [
      { href: "/employees", label: "Employees", icon: Users },
      { href: "/attendance", label: "Attendance", icon: Clock },
      { href: "/leave", label: "Leave", icon: CalendarDays },
      { href: "/availability", label: "Who's away", icon: CalendarOff },
      { href: "/holidays", label: "Holidays", icon: PartyPopper },
      { href: "/payroll", label: "Payroll", icon: Wallet },
      { href: "/documents", label: "Documents", icon: FileCheck2 },
      { href: "/learning", label: "Learning", icon: GraduationCap },
      { href: "/resources", label: "Team links", icon: Link2 },
      { href: "/reimbursements", label: "Reimbursements", icon: Receipt },
      { href: "/appraisals", label: "Appraisals", icon: Trophy },
      { href: "/support", label: "Support", icon: LifeBuoy },
    ],
  },
  {
    title: "Insights",
    items: [
      { href: "/kpis", label: "KPIs", icon: Target },
      { href: "/reports", label: "Reports", icon: FileText },
      { href: "/exports", label: "Downloads", icon: Download },
      { href: "/productivity", label: "Productivity", icon: TrendingUp },
    ],
  },
] as const;

const ceoGroup = {
  title: "CEO",
  items: [{ href: "/allocation", label: "Client allocation", icon: Grid3x3 }],
};

const salesGroup = (showSales: boolean) => ({
  title: "Sales",
  items: [
    { href: "/crm", label: "Leads", icon: Contact },
    ...(showSales ? [{ href: "/crm/reports", label: "Sales reports", icon: ChartColumn }] : []),
  ],
});

const moneyGroup = (showFinance: boolean) => ({
  title: "Money",
  items: [
    { href: "/payments", label: "Vendor payments", icon: HandCoins },
    ...(showFinance ? [{ href: "/cash", label: "Cash register", icon: Banknote }] : []),
  ],
});

const adminGroup = {
  title: "Admin",
  items: [
    { href: "/hiring", label: "Hiring", icon: UserPlus },
    { href: "/settings", label: "Settings", icon: Settings },
  ],
} as const;

const itemClass = "group flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-all duration-200";
const groupTitleClass = "px-3 pb-1.5 text-[0.65rem] font-semibold tracking-[0.18em] text-sidebar-foreground/55 uppercase";

export function SidebarNav({ onNavigate, showAdmin, showFinance, showSales, showCeo }: { onNavigate?: () => void; showAdmin: boolean; showFinance: boolean; showSales: boolean; showCeo: boolean }) {
  const pathname = usePathname();

  return (
    <nav className="flex flex-1 flex-col gap-5 overflow-y-auto px-3 py-2">
      {[navGroups[0], ...(showCeo ? [ceoGroup] : []), salesGroup(showSales), ...navGroups.slice(1), moneyGroup(showFinance), ...(showAdmin ? [adminGroup] : [])].map((group) => (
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
