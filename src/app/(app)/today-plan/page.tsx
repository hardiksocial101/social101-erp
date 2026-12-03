import { TodayPlanView } from "@/components/today-plan/today-plan-view";
import { verifySession } from "@/lib/dal";

export default async function TodayPlanPage() {
  return <TodayPlanView session={await verifySession()} />;
}
