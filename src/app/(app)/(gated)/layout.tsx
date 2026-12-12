import { CheckInDialog } from "@/components/attendance/check-in-dialog";
import { PlanDialog } from "@/components/today-plan/plan-dialog";
import { verifySession } from "@/lib/dal";
import { dateOnly, formatDate } from "@/lib/date";
import { dailyPlanRequired } from "@/lib/gating";
import { prisma } from "@/lib/prisma";
import { loadTodayPlan } from "@/lib/today-plan";
import { mustCheckIn } from "@/lib/in-time";
import { getSettings } from "@/lib/settings";

function Placeholder() {
  return (
    <div aria-hidden className="space-y-6">
      <div className="h-9 w-56 rounded-2xl bg-muted" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-28 rounded-2xl bg-muted" />
        ))}
      </div>
      <div className="h-72 rounded-2xl bg-muted" />
    </div>
  );
}

// Every page in this folder opens only after checking in (when location check-in is on) and
// submitting today's plan. Until then the pop-up sits
// over an empty placeholder. There is deliberately no redirect: redirecting from here looped after
// sign-in and left a blank screen when moving between pages.
export default async function GatedLayout({ children }: { children: React.ReactNode }) {
  const session = await verifySession();

  if (await mustCheckIn(session)) {
    const earliest = (await getSettings()).earliestInTime;
    const [h, m] = earliest.split(":").map(Number);
    return (
      <>
        <Placeholder />
        <CheckInDialog today={dateOnly().toISOString().slice(0, 10)} day={formatDate(dateOnly())} name={session.name.split(" ")[0]} earliest={`${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`} />
      </>
    );
  }

  if (await dailyPlanRequired(session.role)) {
    const today = dateOnly();
    const todayList = await prisma.dailyTodoList.findUnique({
      where: { employeeId_date: { employeeId: session.employeeId, date: today } },
    });
    if (!todayList?.submittedAt) {
      return (
        <>
          <Placeholder />
          <PlanDialog plan={await loadTodayPlan(session)} day={formatDate(today)} name={session.name.split(" ")[0]} required />
        </>
      );
    }
  }

  return children;
}
