import Link from "next/link";
import { importLeads } from "@/app/actions/crm";
import { ActionForm } from "@/components/agency/action-form";
import { LeadForm } from "@/components/crm/forms";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { seesAllLeads } from "@/lib/crm";
import { verifySession } from "@/lib/dal";

export default async function NewLeadPage() {
  const all = await seesAllLeads(await verifySession());
  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <Link href="/crm" className="eyebrow hover:underline">Leads</Link>
        <h1 className="page-title mt-1">Add a lead</h1>
        {!all && <p className="text-sm text-neutral-500">Know someone who needs us? Add them and sales will take it from there.</p>}
      </div>
      <Card><CardContent><LeadForm leadId={null} values={{ name: "", company: "", phone: "", email: "", city: "", budget: "", value: "", message: "", source: "REFERRAL", services: [] }} /></CardContent></Card>
      {all && (
        <Card>
          <CardHeader><CardTitle>Import a list</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-neutral-500">A CSV whose first row has column names: Name, Phone, Email, and optionally Company, City and Notes. People already in the pipeline are skipped.</p>
            <ActionForm action={importLeads} submit="Import" fields={[{ name: "file", label: "CSV file", type: "file", accept: ".csv", required: true, wide: true }]} />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
