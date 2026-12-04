import { FileLink } from "@/components/viewer/file-link";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AREA_LABEL, REQUEST_LABEL, type RequestType } from "@/lib/agency";
import { formatDate } from "@/lib/date";
import { rupees } from "@/lib/payroll";
import { requireClientUser } from "@/lib/portal-session";
import { prisma } from "@/lib/prisma";
import { humanize } from "@/lib/utils";
import { workReport } from "@/lib/work-report";

export default async function PortalInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireClientUser();
  const invoice = await prisma.clientInvoice.findFirst({
    where: { id: (await params).id, clientId: user.clientId, awaitingReview: false },
    include: { payments: { orderBy: { date: "asc" } } },
  });
  if (!invoice) notFound();
  const work = await workReport(user.clientId, invoice.periodStart, invoice.periodEnd);
  const paid = invoice.payments.reduce((t, p) => t + p.amount, 0);

  const sections: [string, string[]][] = [
    ["Content approved or published", work.posts.map((p) => `${formatDate(p.scheduledFor)} · ${humanize(p.format)} · ${p.title}`)],
    ["Shoots", work.shoots.map((s) => `${s.date ? formatDate(s.date) : ""} · ${s.title}`)],
    ["Creative and web work", work.creatives.map((c) => `${REQUEST_LABEL[c.type as RequestType]} · ${c.title}`)],
    ["SEO work", work.seo.map((s) => s.title)],
    ["Reports shared", work.reports.map((r) => `${humanize(r.cadence)} ${AREA_LABEL[r.area].toLowerCase()} · from ${formatDate(r.periodStart)}`)],
    ["Advertising", work.ads.spend ? [`Ad spend ${rupees(work.ads.spend)} · ${work.ads.clicks ?? 0} clicks · ${work.ads.leads ?? 0} leads`] : []],
  ];
  const done = sections.filter(([, items]) => items.length);

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 px-4 py-8">
      <Link href="/portal" className="eyebrow hover:underline">Back to portal</Link>
      <div>
        <h1 className="page-title">Invoice {invoice.number}</h1>
        <p className="text-sm text-neutral-500">{formatDate(invoice.date)} · {rupees(invoice.amount)} · paid {rupees(paid)} · balance {rupees(invoice.amount - paid)}</p>
        {invoice.note && <p className="mt-1 text-sm">{invoice.note}</p>}
        {invoice.fileName && <FileLink href={`/api/invoices/${invoice.id}`} mime="application/pdf" name={invoice.fileName} className="text-sm font-semibold text-primary hover:underline">View the invoice</FileLink>}
      </div>
      <Card>
        <CardHeader><CardTitle>Work from {formatDate(invoice.periodStart)} to {formatDate(invoice.periodEnd)}</CardTitle></CardHeader>
        <CardContent className="space-y-4 text-sm">
          {done.length === 0 && <p className="text-neutral-500">No work is recorded for this period yet.</p>}
          {done.map(([title, items]) => (
            <div key={title}>
              <p className="font-semibold">{title} ({items.length})</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-5 text-neutral-600">{items.map((x, i) => <li key={i} className="break-words">{x}</li>)}</ul>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
