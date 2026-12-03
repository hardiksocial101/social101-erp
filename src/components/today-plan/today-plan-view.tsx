import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TodoPlanForm } from "@/components/today-plan/todo-plan-form";
import { dateOnly, formatDate } from "@/lib/date";
import { prisma } from "@/lib/prisma";

export async function TodayPlanView({ employeeId }: { employeeId: string }) {
  const today = dateOnly();
  const existing = await prisma.dailyTodoList.findUnique({
    where: { employeeId_date: { employeeId, date: today } },
    include: { items: { orderBy: { order: "asc" } } },
  });

  return (
    <div className="mx-auto max-w-lg space-y-6">
      <div>
        <h1 className="page-title">Today&apos;s Plan</h1>
        <p className="text-sm text-neutral-500">{formatDate(today)}</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>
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
