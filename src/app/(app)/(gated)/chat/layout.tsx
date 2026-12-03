import { ChannelList } from "@/components/chat/channel-list";
import { chatOverview, ensureGeneral } from "@/lib/chat";
import { verifySession } from "@/lib/dal";

export default async function ChatLayout({ children }: { children: React.ReactNode }) {
  const session = await verifySession();
  await ensureGeneral(session.employeeId);

  return (
    <div className="flex h-[calc(100dvh-6.5rem)] overflow-hidden rounded-2xl border bg-card lg:h-[calc(100dvh-4.5rem)]">
      <ChannelList initial={await chatOverview(session.employeeId)} />
      {children}
    </div>
  );
}
