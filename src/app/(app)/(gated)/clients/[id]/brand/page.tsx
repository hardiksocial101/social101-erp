import { FileLink } from "@/components/viewer/file-link";
import { notFound } from "next/navigation";
import { addBrandAsset, saveBrandKit } from "@/app/actions/growth";
import { ActionForm } from "@/components/agency/action-form";
import { ClientHeader } from "@/components/agency/client-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireModule } from "@/lib/access";
import { clientAccess } from "@/lib/client-access";
import { verifySession } from "@/lib/dal";
import { prisma } from "@/lib/prisma";

export default async function BrandPage({ params }: { params: Promise<{ id: string }> }) {
  await requireModule("clients");
  const { id } = await params;
  const a = await clientAccess(await verifySession(), id);
  if (!a) notFound();
  const [kit, assets] = await Promise.all([
    prisma.brandKit.findUnique({ where: { clientId: id } }),
    prisma.brandAsset.findMany({ where: { clientId: id }, select: { id: true, name: true, mimeType: true }, orderBy: { name: "asc" } }),
  ]);
  const swatches = (kit?.colors ?? "").split("\n").map((line) => ({ line: line.trim(), hex: line.match(/#[0-9a-fA-F]{6}\b/)?.[0] })).filter((s) => s.line);
  const notes = [["Fonts", kit?.fonts], ["Brand voice", kit?.voice], ["Do", kit?.dos], ["Don't", kit?.donts], ["Guidelines", kit?.guidelines]].filter(([, v]) => v);

  return (
    <div className="max-w-3xl space-y-6">
      <ClientHeader clientId={id} name={a.client.name} active="/brand" />
      <Card>
        <CardHeader><CardTitle>Brand kit</CardTitle></CardHeader>
        <CardContent className="space-y-4 text-sm">
          {swatches.length > 0 && (
            <ul className="flex flex-wrap gap-3">
              {swatches.map((s) => (
                <li key={s.line} className="flex items-center gap-2 rounded-xl border p-2">
                  <span className="size-8 rounded-lg border" style={{ background: s.hex }} />
                  {s.line}
                </li>
              ))}
            </ul>
          )}
          {notes.map(([label, value]) => (
            <div key={label}><p className="font-semibold">{label}</p><p className="break-words whitespace-pre-wrap text-neutral-600">{value}</p></div>
          ))}
          {kit?.assetsUrl && <FileLink href={kit.assetsUrl} name="Brand assets" className="block font-semibold text-primary hover:underline">Brand folder in Drive</FileLink>}
          {assets.length > 0 && (
            <ul className="flex flex-wrap gap-3">
              {assets.map((f) => (
                <li key={f.id}>
                  <FileLink href={`/api/brand/${f.id}`} mime={f.mimeType} name={f.name} className="flex w-32 flex-col items-center gap-1 rounded-xl border p-2 hover:bg-accent">
                    {f.mimeType.startsWith("image/") && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={`/api/brand/${f.id}`} alt="" className="h-16 w-full object-contain" />
                    )}
                    <span className="w-full truncate text-center text-xs">{f.name}</span>
                  </FileLink>
                </li>
              ))}
            </ul>
          )}
          {!kit && assets.length === 0 && <p className="text-neutral-500">Nothing added yet.</p>}
        </CardContent>
      </Card>
      {a.canWork && (
        <>
          <Card>
            <CardHeader><CardTitle>Edit guidelines</CardTitle></CardHeader>
            <CardContent>
              <ActionForm
                action={saveBrandKit.bind(null, id)}
                submit="Save brand kit"
                fields={[
                  { name: "colors", label: "Colours, one per line (e.g. Primary #C4531A)", type: "textarea", defaultValue: kit?.colors ?? "" },
                  { name: "fonts", label: "Fonts", type: "textarea", defaultValue: kit?.fonts ?? "" },
                  { name: "voice", label: "Brand voice", type: "textarea", defaultValue: kit?.voice ?? "" },
                  { name: "dos", label: "Do", type: "textarea", defaultValue: kit?.dos ?? "" },
                  { name: "donts", label: "Don't", type: "textarea", defaultValue: kit?.donts ?? "" },
                  { name: "guidelines", label: "Other guidelines", type: "textarea", defaultValue: kit?.guidelines ?? "" },
                  { name: "assetsUrl", label: "Brand folder link", defaultValue: kit?.assetsUrl ?? "", wide: true },
                ]}
              />
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Upload logos and files</CardTitle></CardHeader>
            <CardContent>
              <ActionForm action={addBrandAsset.bind(null, id)} submit="Upload" resetKey={assets.length} fields={[{ name: "name", label: "Name" }, { name: "file", label: "File, up to 4 MB", type: "file", required: true, accept: ".png,.jpg,.jpeg,.gif,.webp,.pdf,.docx,.pptx" }]} />
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
