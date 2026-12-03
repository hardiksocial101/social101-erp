import { verifySession } from "@/lib/dal";
import { applyMissedWeeklyReportPenalties } from "@/lib/weekly-penalty";
import { Logo } from "@/components/brand/logo";
import { MobileNav } from "@/components/layout/mobile-nav";
import { SidebarNav } from "@/components/layout/sidebar-nav";
import { UserPanel } from "@/components/layout/user-panel";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await verifySession();

  await applyMissedWeeklyReportPenalties();

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col bg-sidebar text-sidebar-accent-foreground lg:flex">
        <div className="flex h-20 items-center px-6">
          <Logo />
        </div>
        <SidebarNav />
        <UserPanel session={session} />
      </aside>
      <MobileNav footer={<UserPanel session={session} />} />
      <main className="min-w-0 flex-1 px-4 py-6 sm:px-8 sm:py-9">
        <div className="mx-auto w-full max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
