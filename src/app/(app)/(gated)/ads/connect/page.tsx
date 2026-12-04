import Link from "next/link";
import { LinkForm } from "@/components/meta/forms";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireModule } from "@/lib/access";
import { requireRole } from "@/lib/dal";
import { metaReady } from "@/lib/meta/graph";
import { discoverAssets } from "@/lib/meta/sync";
import { prisma } from "@/lib/prisma";

export default async function ConnectMetaPage() {
  await requireModule("ads");
  await requireRole(["ADMIN"]);
  const ready = metaReady();
  const [{ found, problems }, linked, clients] = await Promise.all([
    ready ? discoverAssets() : Promise.resolve({ found: [], problems: [] }),
    prisma.metaAsset.findMany({ include: { client: { select: { name: true } } }, orderBy: { name: "asc" } }),
    prisma.client.findMany({ where: { status: { not: "CHURNED" } }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  const clientOf = new Map(linked.map((a) => [`${a.kind}:${a.externalId}`, a.clientId]));
  const seen = new Set(found.map((f) => `${f.kind}:${f.externalId}`));
  const lost = ready && !problems.length ? linked.filter((a) => !seen.has(`${a.kind}:${a.externalId}`)) : [];

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <Link href="/ads" className="eyebrow hover:underline">Ads desk</Link>
        <h1 className="page-title mt-1">Meta accounts</h1>
        <p className="text-sm text-neutral-500">Say which client each ad account and Instagram account belongs to. Only that client&apos;s team and admins see its numbers. Unlinking an account removes its saved figures; reports already made keep theirs. The app reads from Meta and never changes anything there.</p>
      </div>

      {problems.map((p) => <p key={p} role="alert" className="rounded-2xl border border-destructive/40 p-3 text-sm text-destructive">{p}</p>)}

      {found.length > 0 && <LinkForm clients={clients.map((c) => ({ id: c.id, label: c.name }))} rows={found.map((f) => ({ key: `${f.kind}:${f.externalId}`, name: f.name, kind: f.kind, detail: f.detail, clientId: clientOf.get(`${f.kind}:${f.externalId}`) ?? "" }))} />}

      {lost.length > 0 && (
        <Card>
          <CardHeader><CardTitle>Linked, but the token can&apos;t see them</CardTitle></CardHeader>
          <CardContent className="space-y-1 text-sm">
            {lost.map((a) => <p key={a.id}>{a.name} · {a.client.name}</p>)}
            <p className="text-neutral-500">Assign them to the token&apos;s user again in Meta. Their saved numbers stay here.</p>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader><CardTitle>{ready ? "Not seeing an account?" : "Connect Meta"}</CardTitle></CardHeader>
        <CardContent className="space-y-3 text-sm">
          <p>The app reads Meta with one access token, kept only in the hosting settings.</p>
          <ol className="list-decimal space-y-1 pl-5">
            <li>In Meta Business settings for Social101, open <strong>Users → System users</strong> and add one with the Employee role.</li>
            <li>Get each client to share their ad account, Facebook Page and Instagram account with Social101 as a partner, then assign those assets to the system user with view access.</li>
            <li>Generate a token for that user on the 101 ERP app, with no expiry, and these permissions: <span className="font-mono text-xs break-all">ads_read, pages_show_list, pages_read_engagement, instagram_basic, instagram_manage_insights, business_management</span></li>
            <li>In Hostinger add it as <span className="font-mono text-xs">META_ACCESS_TOKEN</span>, with <span className="font-mono text-xs">META_APP_SECRET</span> from the same app, and redeploy.</li>
          </ol>
          <p className="text-neutral-500">Instagram needs a business or creator account connected to a Facebook Page.</p>
        </CardContent>
      </Card>
    </div>
  );
}
