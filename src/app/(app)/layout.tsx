import { verifySession } from "@/lib/dal";
import { sendDailyReminders } from "@/lib/reminders";
import { sendBirthdayWishes } from "@/lib/birthdays";
import { seesAllLeads } from "@/lib/crm";
import { sendFollowUpAlerts } from "@/lib/leads";
import { isFinance, sendVendorDueAlerts } from "@/lib/finance";
import { dateOnly, formatDate } from "@/lib/date";
import { dailyPlanRequired } from "@/lib/gating";
import { prisma } from "@/lib/prisma";
import { loadTodayPlan } from "@/lib/today-plan";
import { PlanDialog } from "@/components/today-plan/plan-dialog";
import { applyMissedWeeklyReportPenalties } from "@/lib/weekly-penalty";
import { Logo } from "@/components/brand/logo";
import { MobileNav } from "@/components/layout/mobile-nav";
import { SidebarNav } from "@/components/layout/sidebar-nav";
import { UserPanel } from "@/components/layout/user-panel";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await verifySession();

  await applyMissedWeeklyReportPenalties();
  await sendDailyReminders();
  await sendBirthdayWishes();
  await sendVendorDueAlerts();
  await sendFollowUpAlerts();
  const showFinance = await isFinance(session);
  const showSales = await seesAllLeads(session);
  const showAdmin = session.role === "ADMIN" || session.role === "HR";
  const showCeo = session.role === "ADMIN";

  // People who aren't gated get the same morning pop-up, which they can skip.
  const today = dateOnly();
  const offerPlan =
    !(await dailyPlanRequired(session.role)) &&
    !(await prisma.dailyTodoList.findUnique({ where: { employeeId_date: { employeeId: session.employeeId, date: today } } }))?.submittedAt;

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col bg-sidebar text-sidebar-accent-foreground lg:flex print:!hidden">
        <div className="flex h-20 items-center px-6">
          <Logo />
        </div>
        <SidebarNav showAdmin={showAdmin} showFinance={showFinance} showSales={showSales} showCeo={showCeo} />
        <UserPanel session={session} />
      </aside>
      <MobileNav showAdmin={showAdmin} showFinance={showFinance} showSales={showSales} showCeo={showCeo} footer={<UserPanel session={session} />} />
      <main className="min-w-0 flex-1 px-4 py-6 sm:px-8 sm:py-9">
        <div className="mx-auto w-full max-w-6xl">{children}</div>
      </main>
      {offerPlan && (
        <PlanDialog plan={await loadTodayPlan(session)} day={formatDate(today)} name={session.name.split(" ")[0]} required={false} />
      )}
    </div>
  );
}
