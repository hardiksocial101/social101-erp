import { requireModule } from "@/lib/access";

export default async function ChatHome() {
  await requireModule("chat");
  return (
    <div className="hidden flex-1 items-center justify-center p-8 text-center md:flex">
      <div>
        <p className="accent-serif text-4xl">Say something.</p>
        <p className="mt-2 text-sm text-neutral-500">Pick a channel or a person on the left.</p>
      </div>
    </div>
  );
}
