import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { verifySession } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { requiresDailyGating } from "@/lib/gating";
import { applyMissedWeeklyReportPenalties } from "@/lib/weekly-penalty";
import { dateOnly } from "@/lib/date";
import { Logo } from "@/components/brand/logo";
import { MobileNav } from "@/components/layout/mobile-nav";
import { SidebarNav } from "@/components/layout/sidebar-nav";
import { UserPanel } from "@/components/layout/user-panel";

const TODO_GATE_EXEMPT_PATHS = ["/today-plan"];

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await verifySession();

  await applyMissedWeeklyReportPenalties();

  if (requiresDailyGating(session.role)) {
    const pathname = (await headers()).get("x-pathname") ?? "";
    if (!TODO_GATE_EXEMPT_PATHS.includes(pathname)) {
      const todayList = await prisma.dailyTodoList.findUnique({
        where: { employeeId_date: { employeeId: session.employeeId, date: dateOnly() } },
      });
      if (!todayList?.submittedAt) {
        redirect("/today-plan");
      }
    }
  }

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col bg-sidebar text-sidebar-accent-foreground lg:flex">
        <div className="flex h-20 items-center px-6">
          <Logo />
        </div>
        <SidebarNav />
        <UserPanel session={session} />
      </aside>
      <MobileNav footer={<UserPanel session={session} />} />
      <main className="min-w-0 flex-1 px-4 py-6 sm:px-8 sm:py-9">
        <div className="mx-auto w-full max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
