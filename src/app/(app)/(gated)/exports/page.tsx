import { selectClass } from "@/components/agency/ui";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { requireModule } from "@/lib/access";
import { periodOptions } from "@/lib/appraisal";
import { EXPORTS, exportRange } from "@/lib/exports";
import { cn } from "@/lib/utils";

export default async function ExportsPage() {
  const session = await requireModule("exports");
  const allowed = [];
  for (const [key, info] of Object.entries(EXPORTS)) if (await info.allowed(session)) allowed.push({ key, ...info });
  const month = exportRange(null, null);
  const from = month.from.toISOString().slice(0, 10);
  const to = month.to.toISOString().slice(0, 10);

  return (
    <div className="max-w-3xl space-y-4">
      <div>
        <h1 className="page-title">Downloads</h1>
        <p className="text-sm text-neutral-500">Spreadsheet files (CSV) that open in Excel or Google Sheets.</p>
      </div>
      {allowed.map((e) => (
        <Card key={e.key}>
          <CardContent>
            <form action={`/api/exports/${e.key}`} method="get" className="flex flex-wrap items-end justify-between gap-3">
              <div className="min-w-0 flex-1 basis-60">
                <p className="font-semibold">{e.title}</p>
                <p className="text-sm text-neutral-500">{e.description}</p>
              </div>
              <div className="flex flex-wrap items-end gap-2">
                {e.filter === "range" && (
                  <>
                    <label className="text-xs text-neutral-500">From<Input type="date" name="from" defaultValue={from} className="w-40" /></label>
                    <label className="text-xs text-neutral-500">To<Input type="date" name="to" defaultValue={to} className="w-40" /></label>
                  </>
                )}
                {e.filter === "period" && (
                  <select name="period" aria-label="Period" className={cn(selectClass, "w-52")}>{periodOptions().map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}</select>
                )}
                <Button type="submit" variant="outline">Download</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
