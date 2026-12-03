import { Logo } from "@/components/brand/logo";

/** Sign-in and first-time setup: an espresso brand panel beside a calm cream form. */
export function AuthShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-sidebar p-12 text-sidebar-accent-foreground lg:flex lg:flex-col lg:justify-between">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(620px_460px_at_78%_38%,rgb(196_83_26/45%),transparent_70%),radial-gradient(500px_400px_at_0%_100%,rgb(28_43_74/55%),transparent_70%)]"
        />
        <Logo className="relative text-2xl" />
        <div className="relative max-w-md animate-rise">
          <p className="text-5xl leading-[1.05] font-bold tracking-tight">
            Run the agency, <span className="accent-serif text-6xl text-[#f0a27c]">beautifully.</span>
          </p>
          <p className="mt-5 text-base leading-relaxed text-sidebar-foreground">
            Your people, projects and clients, together in one quiet place.
          </p>
        </div>
        <p className="relative text-xs tracking-[0.16em] text-sidebar-foreground/70 uppercase">Surat · India</p>
      </aside>

      <main className="flex items-center justify-center px-5 py-12">
        <div className="w-full max-w-sm animate-rise">
          <Logo className="mb-10 text-2xl lg:hidden" />
          <h1 className="page-title">{title}</h1>
          <p className="mt-1.5 mb-8 text-sm text-muted-foreground">{subtitle}</p>
          {children}
        </div>
      </main>
    </div>
  );
}
