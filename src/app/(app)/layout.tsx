import { AppNav } from "@/components/app-nav";
import { listProjectNames } from "@/server/services/projects";

export const dynamic = "force-dynamic";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="print-plain min-h-dvh lg:grid lg:grid-cols-[15.5rem_minmax(0,1fr)]">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-control focus:bg-white focus:p-3">Skip to content</a>
      <AppNav projects={listProjectNames()} />
      <div id="main" tabIndex={-1} className="min-w-0 outline-none">{children}</div>
    </div>
  );
}
