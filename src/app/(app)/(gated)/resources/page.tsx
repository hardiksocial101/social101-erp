import Link from "next/link";
import { Pin } from "lucide-react";
import { removeResource, saveResource } from "@/app/actions/learning";
import { ActionForm, type FieldSpec } from "@/components/agency/action-form";
import { roleOptions } from "@/components/learning/module-fields";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { FileLink } from "@/components/viewer/file-link";
import { requireModule } from "@/lib/access";
import { JOB_LABEL, JobRole } from "@/lib/agency";
import { canManageLearning } from "@/lib/learning";
import { prisma } from "@/lib/prisma";

type Resource = { title: string; url: string; category: string; description: string | null; jobRole: string | null; pinned: boolean };

const fields = (r?: Resource): FieldSpec[] => [
  { name: "title", label: "Name", required: true, defaultValue: r?.title },
  { name: "url", label: "Link", required: true, defaultValue: r?.url, placeholder: "https://…" },
  { name: "category", label: "Category", required: true, defaultValue: r?.category, placeholder: "Drive folders, Tools, Templates, Forms…" },
  { name: "jobRole", label: "Mainly for", type: "select", options: roleOptions, defaultValue: r?.jobRole ?? "" },
  { name: "pinned", label: "Pin to the top?", type: "select", options: [["no", "No"], ["yes", "Yes"]], defaultValue: r?.pinned ? "yes" : "no" },
  { name: "description", label: "What it's for (never put passwords here)", type: "textarea", defaultValue: r?.description ?? "" },
];

export default async function ResourcesPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const session = await requireModule("resources");
  const manage = canManageLearning(session.role);
  const q = ((await searchParams).q ?? "").trim().slice(0, 80);
  const links = await prisma.resource.findMany({
    where: q ? { OR: [{ title: { contains: q } }, { category: { contains: q } }, { description: { contains: q } }] } : {},
    orderBy: [{ pinned: "desc" }, { title: "asc" }],
  });
  const pinned = links.filter((l) => l.pinned);
  const categories = [...new Set(links.filter((l) => !l.pinned).map((l) => l.category))].sort((a, b) => a.localeCompare(b));
  const groups = [...(pinned.length ? [["Pinned", pinned] as const] : []), ...categories.map((c) => [c, links.filter((l) => !l.pinned && l.category === c)] as const)];

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="page-title">Team links</h1>
        <p className="text-sm text-neutral-500">
          Drives, tools, templates and forms everyone needs. Training lives under <Link href="/learning" className="font-semibold text-primary hover:underline">Learning</Link>.
        </p>
      </div>
      <form className="flex gap-2"><Input name="q" defaultValue={q} aria-label="Search links" placeholder="Search links" /><Button type="submit">Search</Button></form>
      {links.length === 0 && <p className="text-sm text-neutral-500">{q ? "Nothing matches." : "No links yet."}</p>}
      {groups.map(([title, list]) => (
        <Card key={title}>
          <CardHeader><CardTitle className="flex items-center gap-2">{title === "Pinned" && <Pin className="size-4 text-primary" />}{title}</CardTitle></CardHeader>
          <CardContent>
            <ul className="divide-y">
              {list.map((r) => (
                <li key={r.id} className="space-y-1 py-3 text-sm">
                  <p className="flex flex-wrap items-center gap-2">
                    <FileLink href={r.url} name={r.title} className="font-semibold break-words text-primary hover:underline">{r.title}</FileLink>
                    {r.pinned && <Badge variant="outline">{r.category}</Badge>}
                    {r.jobRole && <Badge variant="secondary">{JOB_LABEL[r.jobRole as JobRole] ?? r.jobRole}</Badge>}
                  </p>
                  {r.description && <p className="break-words whitespace-pre-wrap text-neutral-600">{r.description}</p>}
                  {manage && (
                    <details>
                      <summary className="cursor-pointer text-xs text-neutral-500">Edit</summary>
                      <div className="mt-3 space-y-2 border-t pt-3">
                        <ActionForm action={saveResource.bind(null, r.id)} submit="Save" fields={fields(r)} />
                        <form action={removeResource.bind(null, r.id)}><Button type="submit" size="sm" variant="ghost">Remove</Button></form>
                      </div>
                    </details>
                  )}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ))}
      {manage && (
        <Card>
          <CardHeader><CardTitle>Add a link</CardTitle></CardHeader>
          <CardContent><ActionForm action={saveResource.bind(null, null)} submit="Add link" resetKey={links.length} fields={fields()} /></CardContent>
        </Card>
      )}
    </div>
  );
}
