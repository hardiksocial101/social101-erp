import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TodoPlanForm } from "@/components/today-plan/todo-plan-form";
import { verifySession } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { dateOnly, formatDate } from "@/lib/date";

export default async function TodayPlanPage() {
  const session = await verifySession();
  const today = dateOnly();

  const existing = await prisma.dailyTodoList.findUnique({
    where: { employeeId_date: { employeeId: session.employeeId, date: today } },
    include: { items: { orderBy: { order: "asc" } } },
  });

  return (
    <div className="mx-auto max-w-lg space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-neutral-900">Today&apos;s Plan</h1>
        <p className="text-sm text-neutral-500">{formatDate(today)}</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm font-medium text-neutral-500">
            {existing?.submittedAt ? "What are you working on today?" : "List what you plan to work on today"}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <TodoPlanForm initialItems={existing?.items.map((i) => i.description) ?? []} />
        </CardContent>
      </Card>

      {!existing?.submittedAt && (
        <p className="text-center text-xs text-neutral-400">
          You&apos;ll get access to the rest of the app once you submit today&apos;s plan.
        </p>
      )}
    </div>
  );
}
