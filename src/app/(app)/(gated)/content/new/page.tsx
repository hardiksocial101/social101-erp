import { createPost } from "@/app/actions/content";
import { PostForm } from "@/components/content/post-form";
import { Card, CardContent } from "@/components/ui/card";
import { clientScope } from "@/lib/client-scope";
import { requireModule } from "@/lib/access";
import { awayNotes } from "@/lib/availability";
import { prisma } from "@/lib/prisma";

export default async function NewPostPage({ searchParams }: { searchParams: Promise<{ client?: string; date?: string }> }) {
  const session = await requireModule("content");
  const { client, date } = await searchParams;
  const away = await awayNotes();
  const [clients, employees] = await Promise.all([
    prisma.client.findMany({ where: { status: { not: "CHURNED" }, AND: [clientScope(session)] }, orderBy: { name: "asc" } }),
    prisma.employee.findMany({ where: { status: { not: "EXITED" } }, orderBy: { firstName: "asc" } }),
  ]);

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="page-title">New post</h1>
        <p className="text-sm text-neutral-500">Save it first, then add images.</p>
      </div>
      {clients.length === 0 ? (
        <p className="text-sm text-neutral-500">Add a client before planning content.</p>
      ) : (
        <Card>
          <CardContent>
            <PostForm
              action={createPost}
              clients={clients.map((c) => ({ id: c.id, label: c.name }))}
              employees={employees.map((e) => ({ id: e.id, label: `${e.firstName} ${e.lastName}${away.has(e.id) ? ` · ${away.get(e.id)}` : ""}` }))}
              defaults={{
                clientId: clients.some((c) => c.id === client) ? client : undefined,
                scheduledFor: /^\d{4}-\d{2}-\d{2}$/.test(date ?? "") ? date : undefined,
                platforms: ["INSTAGRAM"],
              }}
              submitLabel="Create post"
            />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
