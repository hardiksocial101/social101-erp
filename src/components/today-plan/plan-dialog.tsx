"use client";

import { useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { Dialog } from "@base-ui/react/dialog";
import { logout } from "@/app/actions/auth";
import { TodoPlanForm } from "@/components/today-plan/todo-plan-form";
import type { TodayPlanData } from "@/lib/today-plan";

const noSubscription = () => () => {};

function wasSkipped(key: string) {
  try {
    return window.sessionStorage.getItem("plan-skipped") === key;
  } catch {
    return false;
  }
}

/** The morning pop-up. Required for gated staff; admins can skip it for the day. */
export function PlanDialog({ plan, day, name, required }: { plan: TodayPlanData; day: string; name: string; required: boolean }) {
  const pathname = usePathname();
  const [closed, setClosed] = useState(false);
  // On the server we assume "skipped", so the optional pop-up never flashes before storage is read.
  const skipKey = `${day}:${name}`;
  const skipped = useSyncExternalStore(noSubscription, () => wasSkipped(skipKey), () => true);
  const open = required || (!closed && !skipped && pathname !== "/today-plan");

  function skip() {
    try {
      window.sessionStorage.setItem("plan-skipped", skipKey);
    } catch {
      // Without storage the pop-up simply returns on the next full load.
    }
    setClosed(true);
  }

  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && !required && skip()} disablePointerDismissal={required}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-neutral-950/45 backdrop-blur-sm transition-opacity duration-300 data-ending-style:opacity-0 data-starting-style:opacity-0" />
        <Dialog.Popup className="fixed top-1/2 left-1/2 z-50 max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-3xl bg-popover p-6 shadow-2xl ring-1 ring-border transition-all duration-300 outline-none data-starting-style:translate-y-[-46%] data-starting-style:opacity-0">
          <p className="eyebrow">{day}</p>
          <Dialog.Title className="page-title mt-1">
            What&apos;s the plan, <span className="accent-serif text-[1.2em]">{name}</span>?
          </Dialog.Title>
          <Dialog.Description className="mt-1 mb-5 text-sm text-neutral-500">
            {required ? "Add today's to-dos to open the rest of the app." : "Add today's to-dos, or skip for now."}
          </Dialog.Description>
          <TodoPlanForm plan={plan} stay />
          <div className="mt-3 text-center">
            {required ? (
              <form action={logout}>
                <button type="submit" className="cursor-pointer text-xs text-neutral-500 hover:underline">
                  Log out
                </button>
              </form>
            ) : (
              <button type="button" onClick={skip} className="cursor-pointer text-sm font-semibold text-neutral-500 hover:underline">
                Skip for today
              </button>
            )}
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
