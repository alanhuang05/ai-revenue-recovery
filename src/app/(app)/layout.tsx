import Link from "next/link";

export const dynamic = "force-dynamic";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-10 focus:bg-white focus:p-3">Skip to content</a>
      <header className="no-print bg-navy text-white">
        <nav aria-label="Main" className="mx-auto flex max-w-6xl items-center gap-6 px-4 py-3.5 text-sm font-medium sm:px-6">
          <Link href="/" className="mr-auto font-serif text-lg">RevenueLens</Link>
          <Link href="/dashboard" className="hover:underline">Dashboard</Link>
          <Link href="/projects/new" className="hover:underline">New assessment</Link>
        </nav>
      </header>
      <div id="main">{children}</div>
    </>
  );
}
