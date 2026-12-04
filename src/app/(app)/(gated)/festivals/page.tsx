import { addFestival, confirmFestival, loadFestivals, removeFestival } from "@/app/actions/workplace";
import { ActionForm } from "@/components/agency/action-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { verifySession } from "@/lib/dal";
import { dateOnly, formatDate } from "@/lib/date";
import { prisma } from "@/lib/prisma";
import { humanize } from "@/lib/utils";

export default async function FestivalsPage() {
  const session = await verifySession();
  const today = dateOnly();
  const festivals = await prisma.festival.findMany({ where: { date: { gte: today } }, orderBy: { date: "asc" } });
  const months = [...new Set(festivals.map((f) => f.date.toISOString().slice(0, 7)))];
  const canRemove = session.role !== "EMPLOYEE";

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Festival calendar</h1>
          <p className="text-sm text-neutral-500">For planning content. Dates marked “confirm” follow the lunar calendar and can differ by a day or more.</p>
        </div>
        <form action={loadFestivals}><Button type="submit" variant="outline">Load 2027 starter list</Button></form>
      </div>
      {festivals.length === 0 && <p className="text-sm text-neutral-500">Nothing yet. Load the starter list, then adjust it.</p>}
      {months.map((m) => (
        <Card key={m}>
          <CardHeader><CardTitle>{new Date(`${m}-01`).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" })}</CardTitle></CardHeader>
          <CardContent>
            <ul className="divide-y">
              {festivals.filter((f) => f.date.toISOString().startsWith(m)).map((f) => (
                <li key={f.id} className="flex flex-wrap items-center justify-between gap-3 py-2 text-sm">
                  <span><span className="inline-block w-28 text-neutral-500">{formatDate(f.date)}</span><span className="font-medium">{f.name}</span>{f.note && <span className="ml-2 text-xs text-neutral-500">{f.note}</span>}</span>
                  <span className="flex items-center gap-2">
                    <Badge variant="secondary">{humanize(f.kind)}</Badge>
                    {f.check && <form action={confirmFestival.bind(null, f.id)}><Button type="submit" size="xs" variant="outline" title="Mark the date as checked">Confirm date</Button></form>}
                    {canRemove && <form action={removeFestival.bind(null, f.id)}><Button type="submit" size="xs" variant="ghost">Remove</Button></form>}
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ))}
      <Card>
        <CardHeader><CardTitle>Add or correct a date</CardTitle></CardHeader>
        <CardContent>
          <ActionForm action={addFestival} submit="Save" resetKey={festivals.length} fields={[{ name: "name", label: "Name", required: true }, { name: "date", label: "Date", type: "date", required: true }, { name: "kind", label: "Type", type: "select", options: [["FESTIVAL", "Festival"], ["NATIONAL", "National"], ["OBSERVANCE", "Observance"]] }, { name: "note", label: "Content note" }]} />
        </CardContent>
      </Card>
    </div>
  );
}
