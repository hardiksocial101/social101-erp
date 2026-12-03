import { Card, CardContent } from "@/components/ui/card";
import { TodoPlanForm } from "@/components/today-plan/todo-plan-form";
import { dateOnly, formatDate } from "@/lib/date";
import type { SessionPayload } from "@/lib/session";
import { loadTodayPlan } from "@/lib/today-plan";

export async function TodayPlanView({ session }: { session: SessionPayload }) {
  const plan = await loadTodayPlan(session);

  return (
    <div className="mx-auto max-w-lg space-y-6">
      <div>
        <h1 className="page-title">Today&apos;s plan</h1>
        <p className="text-sm text-neutral-500">{formatDate(dateOnly())}</p>
      </div>
      <Card>
        <CardContent>
          <TodoPlanForm key={String(plan.submitted)} plan={plan} />
        </CardContent>
      </Card>
    </div>
  );
}
