import { ChannelList } from "@/components/chat/channel-list";
import { requireModule } from "@/lib/access";
import { chatOverview, ensureGeneral } from "@/lib/chat";

export default async function ChatLayout({ children }: { children: React.ReactNode }) {
  const session = await requireModule("chat");
  await ensureGeneral(session.employeeId);

  return (
    <div className="flex h-[calc(100dvh-6.5rem)] overflow-hidden rounded-2xl border bg-card lg:h-[calc(100dvh-4.5rem)]">
      <ChannelList initial={await chatOverview(session.employeeId)} />
      {children}
    </div>
  );
}
