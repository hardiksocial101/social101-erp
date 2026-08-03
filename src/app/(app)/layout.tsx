import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { verifySession } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { requiresDailyGating } from "@/lib/gating";
import { applyMissedWeeklyReportPenalties } from "@/lib/weekly-penalty";
import { dateOnly } from "@/lib/date";
import { SidebarNav } from "@/components/layout/sidebar-nav";
import { Topbar } from "@/components/layout/topbar";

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
    <div className="flex min-h-screen">
      <aside className="flex w-60 flex-col border-r border-neutral-200 bg-white">
        <div className="flex h-14 items-center border-b border-neutral-200 px-4">
          <span className="text-sm font-semibold text-neutral-900">Social101 HRMS</span>
        </div>
        <SidebarNav />
      </aside>
      <div className="flex flex-1 flex-col">
        <Topbar session={session} />
        <main className="flex-1 bg-neutral-50 p-6">{children}</main>
      </div>
    </div>
  );
}
