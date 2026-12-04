import Link from "next/link";
import { ProgressBar } from "@/components/agency/ui";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { myModules } from "@/lib/learning";

/** What this person still has to learn: required modules, plus onboarding while they're new. */
export async function LearningCard({ employeeId }: { employeeId: string }) {
  const { modules, isNew } = await myModules(employeeId);
  const open = modules.filter((m) => m.done < m.total && (m.required || (isNew && m.category === "ONBOARDING")));
  if (!open.length) return null;
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="text-base">{isNew ? "Your onboarding" : "Learning to finish"}</CardTitle>
        <Link href="/learning" className="text-xs font-semibold text-primary hover:underline">All learning</Link>
      </CardHeader>
      <CardContent>
        <ul className="space-y-3">
          {open.slice(0, 5).map((m) => (
            <li key={m.id} className="space-y-1 text-sm">
              <div className="flex justify-between gap-3">
                <Link href={`/learning/${m.id}`} className="font-medium hover:underline">{m.title}</Link>
                <span className="shrink-0 text-neutral-500">{m.done} of {m.total}</span>
              </div>
              <ProgressBar done={m.done} total={m.total} />
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
