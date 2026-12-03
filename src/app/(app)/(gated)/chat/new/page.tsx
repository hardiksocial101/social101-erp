import Link from "next/link";
import { startDirect } from "@/app/actions/chat";
import { NewChannelForm } from "@/components/chat/new-channel-form";
import { verifySession } from "@/lib/dal";
import { prisma } from "@/lib/prisma";

export default async function NewConversationPage() {
  const session = await verifySession();
  const employees = await prisma.employee.findMany({
    where: { status: { not: "EXITED" }, id: { not: session.employeeId } },
    orderBy: { firstName: "asc" },
  });
  const people = employees.map((e) => ({ id: e.id, name: `${e.firstName} ${e.lastName}`, role: e.designation }));

  return (
    <section className="flex min-w-0 flex-1 flex-col gap-8 overflow-y-auto rounded-2xl border bg-card p-5">
      <Link href="/chat" className="text-sm font-semibold text-primary md:hidden">
        ← Back
      </Link>
      <div className="space-y-3">
        <h2 className="text-lg font-semibold">Message someone</h2>
        {people.length === 0 ? (
          <p className="text-sm text-neutral-500">Add colleagues under Employees to start chatting.</p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {people.map((p) => (
              <form key={p.id} action={startDirect.bind(null, p.id)}>
                <button type="submit" className="flex w-full cursor-pointer items-center gap-3 rounded-xl border p-3 text-left transition-colors hover:bg-accent">
                  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-secondary text-xs font-bold">{p.name.charAt(0)}</span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">{p.name}</span>
                    <span className="block truncate text-xs text-neutral-500">{p.role}</span>
                  </span>
                </button>
              </form>
            ))}
          </div>
        )}
      </div>
      <div className="max-w-md space-y-3 border-t pt-6">
        <h2 className="text-lg font-semibold">Start a channel</h2>
        <NewChannelForm people={people} />
      </div>
    </section>
  );
}
