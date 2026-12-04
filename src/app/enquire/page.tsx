import type { Metadata } from "next";
import { Logo } from "@/components/brand/logo";
import { EnquiryForm } from "@/components/crm/enquiry-form";
import { newFormTicket } from "@/lib/form-ticket";

export const metadata: Metadata = { title: "Work with Social101", description: "Tell us about your brand and what you need." };

const TRACKED = ["utm_source", "utm_medium", "utm_campaign", "gclid", "fbclid", "page_url"];

export default async function EnquirePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const one = (key: string) => (typeof params[key] === "string" ? (params[key] as string).slice(0, 500) : "");
  const tracking = Object.fromEntries(TRACKED.map((k) => [k, one(k)]).filter(([, v]) => v));
  const embedded = one("embed") === "1";
  return (
    <div className="mx-auto w-full max-w-xl space-y-6 px-4 py-8">
      {!embedded && (
        <header className="space-y-4">
          <Logo />
          <h1 className="page-title">Let&apos;s talk about your <span className="accent-serif text-[1.2em]">brand</span></h1>
        </header>
      )}
      <EnquiryForm tracking={tracking} ticket={newFormTicket()} />
    </div>
  );
}
