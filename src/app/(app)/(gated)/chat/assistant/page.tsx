import Link from "next/link";
import { clearAssistant } from "@/app/actions/assistant";
import { AssistantPanel } from "@/components/chat/assistant-panel";
import { Button } from "@/components/ui/button";
import { requireModule } from "@/lib/access";
import { aiConfigured } from "@/lib/ai";
import { prisma } from "@/lib/prisma";

export default async function AssistantPage() {
  const session = await requireModule("chat");
  const turns = (await prisma.assistantTurn.findMany({ where: { employeeId: session.employeeId, body: { not: "" } }, orderBy: { createdAt: "desc" }, take: 60 })).reverse();
  const enabled = aiConfigured();
  return (
    <section className="flex min-w-0 flex-1 flex-col">
      <header className="flex items-center justify-between gap-3 border-b px-4 py-3">
        <div>
          <Link href="/chat" className="text-sm font-semibold text-primary md:hidden">← Back</Link>
          <h2 className="font-semibold">Social101 assistant</h2>
          <p className="text-xs text-neutral-500">{enabled ? "Only you can see this conversation." : "Switches on once an admin adds the AI key in the hosting settings."}</p>
        </div>
        {turns.length > 0 && <form action={clearAssistant}><Button type="submit" size="sm" variant="ghost">Clear</Button></form>}
      </header>
      <AssistantPanel turns={turns.map((t) => ({ id: t.id, role: t.role, body: t.body }))} enabled={enabled} />
    </section>
  );
}
