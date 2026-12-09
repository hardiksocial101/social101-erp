import { allowedModules } from "@/lib/access";
import { autoCheckOutMissed } from "@/lib/auto-checkout";
import { verifySession } from "@/lib/dal";
import { sendDailyReminders } from "@/lib/reminders";
import { sendBirthdayWishes } from "@/lib/birthdays";
import { sendFollowUpAlerts } from "@/lib/leads";
import { sendVendorDueAlerts } from "@/lib/finance";
import { dateOnly, formatDate } from "@/lib/date";
import { dailyPlanRequired } from "@/lib/gating";
import { prisma } from "@/lib/prisma";
import { loadTodayPlan } from "@/lib/today-plan";
import { mustCheckIn } from "@/lib/in-time";
import { sendHoursReminders } from "@/lib/month-hours";
import { PlanDialog } from "@/components/today-plan/plan-dialog";
import { applyMissedWeeklyReportPenalties } from "@/lib/weekly-penalty";
import { LiveNotifications } from "@/components/notifications/live-notifications";
import { Toaster } from "@/components/ui/sonner";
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
  await autoCheckOutMissed();
  await sendHoursReminders();
  const access = { role: session.role, modules: await allowedModules(session.role) };

  // People who aren't gated get the same morning pop-up, which they can skip.
  const today = dateOnly();
  const offerPlan =
    !(await dailyPlanRequired(session.role)) &&
    !(await mustCheckIn(session)) &&
    !(await prisma.dailyTodoList.findUnique({ where: { employeeId_date: { employeeId: session.employeeId, date: today } } }))?.submittedAt;

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col bg-sidebar text-sidebar-accent-foreground lg:flex print:!hidden">
        <div className="flex h-20 items-center px-6">
          <Logo />
        </div>
        <SidebarNav access={access} />
        <UserPanel session={session} />
      </aside>
      <MobileNav access={access} footer={<UserPanel session={session} />} />
      <main className="min-w-0 flex-1 px-4 py-6 sm:px-8 sm:py-9">
        <div className="mx-auto w-full max-w-6xl">{children}</div>
      </main>
      <LiveNotifications />
      <Toaster position="top-right" />
      {offerPlan && (
        <PlanDialog plan={await loadTodayPlan(session)} day={formatDate(today)} name={session.name.split(" ")[0]} required={false} />
      )}
    </div>
  );
}
