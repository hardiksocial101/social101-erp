import Link from "next/link";
import { headers } from "next/headers";
import { setDefaultLeadOwner } from "@/app/actions/crm";
import { selectClass } from "@/components/agency/ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireModule } from "@/lib/access";
import { googleConfigured, metaStatus } from "@/lib/ad-leads";
import { requireRole } from "@/lib/dal";
import { formatDateTime } from "@/lib/date";
import { leadPeople } from "@/lib/leads";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";
import { cn } from "@/lib/utils";

function Code({ children }: { children: string }) {
  return <pre className="overflow-x-auto rounded-xl border bg-muted p-3 font-mono text-xs whitespace-pre-wrap break-all select-all">{children}</pre>;
}

const Ready = ({ ok, label }: { ok: boolean; label: string }) => <Badge variant={ok ? "default" : "outline"}>{label}: {ok ? "set" : "not set"}</Badge>;

export default async function ConnectPage() {
  await requireModule("leads");
  await requireRole(["ADMIN"]);
  const h = await headers();
  const origin = process.env.APP_URL?.replace(/\/+$/, "") || `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
  const [settings, people, latest] = await Promise.all([
    getSettings(),
    leadPeople(),
    prisma.lead.findMany({ where: { source: { in: ["WEBSITE", "META_AD", "GOOGLE_AD"] } }, orderBy: { createdAt: "desc" }, take: 8 }),
  ]);
  const meta = metaStatus();
  const snippet = `<div id="social101-enquiry"></div>
<script>
(function () {
  var q = new URLSearchParams(window.location.search);
  q.set("embed", "1");
  q.set("page_url", window.location.href);
  var f = document.createElement("iframe");
  f.src = "${origin}/enquire?" + q.toString();
  f.title = "Enquiry form";
  f.style.cssText = "width:100%;max-width:640px;height:760px;border:0";
  document.getElementById("social101-enquiry").appendChild(f);
  window.addEventListener("message", function (e) {
    if (e.origin === "${origin}" && e.data && e.data.type === "social101-lead") {
      // Put your Meta Pixel or Google conversion call here.
    }
  });
})();
</script>`;

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <Link href="/crm" className="eyebrow hover:underline">Leads</Link>
        <h1 className="page-title mt-1">Website &amp; ads</h1>
        <p className="text-sm text-neutral-500">Connect these once, and enquiries arrive as leads on their own.</p>
      </div>

      <Card>
        <CardHeader><CardTitle>Who gets new enquiries</CardTitle></CardHeader>
        <CardContent>
          <form action={setDefaultLeadOwner} className="flex flex-wrap gap-2">
            <select key={settings.leadOwnerId ?? ""} name="ownerId" aria-label="Default owner" defaultValue={settings.leadOwnerId ?? ""} className={cn(selectClass, "w-72")}><option value="">Nobody: alert all BD executives and admins</option>{people.map((p) => <option key={p.id} value={p.id}>{p.firstName} {p.lastName}</option>)}</select>
            <Button type="submit" variant="outline">Save</Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>1. Your website</CardTitle></CardHeader>
        <CardContent className="space-y-3 text-sm">
          <p>Easiest: paste this where the enquiry form should appear. It keeps the campaign details from the page&apos;s address.</p>
          <Code>{snippet}</Code>
          <p>Or link straight to the hosted form: <Link href="/enquire" target="_blank" className="font-semibold text-primary hover:underline">{origin}/enquire</Link></p>
          <p>Or keep your own form and have your developer send it here as form data or JSON:</p>
          <Code>{`POST ${origin}/api/public/leads
name (required), phone or email (one required),
company, city, budget, message, services,
utm_source, utm_medium, utm_campaign, gclid, fbclid, page_url
services values: SOCIAL_MEDIA, ADS, SEO, WEBSITE, PRODUCTION, BRANDING`}</Code>
          <p className="text-xs text-neutral-500">If your form sends from the browser, set WEBSITE_ORIGIN in the hosting settings to your website&apos;s address so only it is allowed.</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>2. Meta lead ads (Facebook and Instagram)</CardTitle></CardHeader>
        <CardContent className="space-y-3 text-sm">
          <p className="flex flex-wrap gap-2"><Ready ok={meta.verifyToken} label="META_VERIFY_TOKEN" /><Ready ok={meta.appSecret} label="META_APP_SECRET" /><Ready ok={meta.pageToken} label="META_PAGE_TOKEN" /></p>
          <ol className="list-decimal space-y-1 pl-5">
            <li>At developers.facebook.com, create an app for your business.</li>
            <li>In Hostinger add META_VERIFY_TOKEN (any long random word you choose), META_APP_SECRET (from the app) and META_PAGE_TOKEN (a long-lived token for your Facebook Page with lead retrieval permission), then redeploy.</li>
            <li>In the app, add Webhooks for “Page”, use this callback address and your verify token, and subscribe to the “leadgen” field:</li>
          </ol>
          <Code>{`${origin}/api/public/leads/meta`}</Code>
          <p>Then subscribe your Page to the app, and send a test with Meta&apos;s Lead Ads Testing Tool. Meta may require business verification and app review before live leads flow.</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>3. Google Ads lead forms</CardTitle></CardHeader>
        <CardContent className="space-y-3 text-sm">
          <p><Ready ok={googleConfigured()} label="GOOGLE_LEADS_KEY" /></p>
          <ol className="list-decimal space-y-1 pl-5">
            <li>In Hostinger add GOOGLE_LEADS_KEY (any long random word you choose), then redeploy.</li>
            <li>In Google Ads, edit the lead form, open “Lead delivery” and choose webhook.</li>
            <li>Paste this address, enter the same key, and press “Send test data”. A lead marked “Test” should appear.</li>
          </ol>
          <Code>{`${origin}/api/public/leads/google`}</Code>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Latest arrivals</CardTitle></CardHeader>
        <CardContent>
          {latest.length === 0 ? <p className="text-sm text-neutral-500">Nothing from the website or ads yet.</p> : (
            <ul className="divide-y text-sm">{latest.map((l) => <li key={l.id} className="flex flex-wrap justify-between gap-2 py-2"><Link href={`/crm/${l.id}`} className="font-medium text-primary hover:underline">{l.name}</Link><span className="text-xs text-neutral-500">{l.source.replace("_", " ").toLowerCase()}{l.isTest && " · test"}{l.needsDetails && " · answers pending"} · {formatDateTime(l.createdAt)}</span></li>)}</ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
