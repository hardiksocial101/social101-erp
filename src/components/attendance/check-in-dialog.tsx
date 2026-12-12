"use client";

import { Dialog } from "@base-ui/react/dialog";
import { logout } from "@/app/actions/auth";
import { LocationCheckIn } from "@/components/attendance/location-check-in";
import { WfhAskToday } from "@/components/wfh/wfh-forms";

/** The morning check-in. It can't be closed: the app opens once they have checked in. */
export function CheckInDialog({ day, name, earliest, today }: { day: string; name: string; earliest: string; today: string }) {
  return (
    <Dialog.Root open disablePointerDismissal>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-neutral-950/45 backdrop-blur-sm" />
        <Dialog.Popup className="fixed top-1/2 left-1/2 z-50 max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-3xl bg-popover p-6 shadow-2xl ring-1 ring-border outline-none">
          <p className="eyebrow">{day}</p>
          <Dialog.Title className="page-title mt-1">
            Time to check in, <span className="accent-serif text-[1.2em]">{name}</span>
          </Dialog.Title>
          <Dialog.Description className="mt-1 mb-5 text-sm text-neutral-500">
            Check in with your location to start the day. Your hours count from now, or from {earliest} if it&apos;s earlier.
          </Dialog.Description>
          <LocationCheckIn needLocation label="Check in" />
          <WfhAskToday today={today} />
          <form action={logout} className="mt-4 text-center">
            <button type="submit" className="cursor-pointer text-xs text-neutral-500 hover:underline">
              Log out
            </button>
          </form>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
