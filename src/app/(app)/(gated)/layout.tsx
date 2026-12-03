import { TodayPlanView } from "@/components/today-plan/today-plan-view";
import { verifySession } from "@/lib/dal";
import { dateOnly } from "@/lib/date";
import { requiresDailyGating } from "@/lib/gating";
import { prisma } from "@/lib/prisma";

// Every page in this folder opens only after today's plan is submitted. Until then the plan form is
// shown in its place. There is deliberately no redirect: redirecting from here looped after sign-in
// and left a blank screen when moving between pages.
export default async function GatedLayout({ children }: { children: React.ReactNode }) {
  const session = await verifySession();

  if (requiresDailyGating(session.role)) {
    const todayList = await prisma.dailyTodoList.findUnique({
      where: { employeeId_date: { employeeId: session.employeeId, date: dateOnly() } },
    });
    if (!todayList?.submittedAt) return <TodayPlanView employeeId={session.employeeId} />;
  }

  return children;
}
