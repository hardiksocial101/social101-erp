"use client";

import { useState } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { Menu, X } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { SidebarNav } from "@/components/layout/sidebar-nav";

/** Phone and tablet header with a slide-in menu. `footer` is the signed-in user panel. */
export function MobileNav({ footer, showAdmin, showFinance, showSales, showCeo }: { footer: React.ReactNode; showAdmin: boolean; showFinance: boolean; showSales: boolean; showCeo: boolean }) {
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-sidebar-border bg-sidebar px-4 text-sidebar-accent-foreground lg:hidden print:hidden">
      <Logo />
      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Trigger
          aria-label="Open menu"
          className="grid size-10 cursor-pointer place-items-center rounded-full hover:bg-sidebar-accent"
        >
          <Menu className="size-5" />
        </Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-40 bg-neutral-950/45 transition-opacity duration-300 data-ending-style:opacity-0 data-starting-style:opacity-0" />
          <Dialog.Popup className="fixed inset-y-0 left-0 z-50 flex w-[17rem] max-w-[85vw] flex-col bg-sidebar text-sidebar-accent-foreground shadow-2xl transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] outline-none data-ending-style:-translate-x-full data-starting-style:-translate-x-full">
            <div className="flex h-16 items-center justify-between px-5">
              <Dialog.Title className="contents">
                <Logo />
              </Dialog.Title>
              <Dialog.Close
                aria-label="Close menu"
                className="grid size-9 cursor-pointer place-items-center rounded-full hover:bg-sidebar-accent"
              >
                <X className="size-5" />
              </Dialog.Close>
            </div>
            <SidebarNav showAdmin={showAdmin} showFinance={showFinance} showSales={showSales} showCeo={showCeo} onNavigate={() => setOpen(false)} />
            {footer}
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </header>
  );
}
