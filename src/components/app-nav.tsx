"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { Logo } from "./brand/logo";
import { Icon, type IconName } from "./icons";

type Project = { id: string; name: string; customerName: string; isDemo: boolean };
const SECTIONS: [path: string, label: string, icon: IconName][] = [
  ["", "Overview", "overview"], ["/documents", "Documents", "documents"], ["/obligations", "Obligations", "obligations"], ["/evidence", "Evidence", "evidence"],
  ["/invoices", "Invoices", "invoices"], ["/findings", "Findings", "findings"], ["/report", "Report", "report"],
];
const item = (active: boolean) =>
  `flex min-h-10 items-center gap-2.5 rounded-control px-2.5 text-sm transition-colors duration-150 ${active ? "bg-tint font-semibold text-brand-hover" : "font-medium text-muted hover:bg-hover hover:text-ink"}`;

function MainLinks({ pathname, projects, currentId }: { pathname: string; projects: Project[]; currentId?: string }) {
  const others = projects.filter((p) => p.id !== currentId).slice(0, 6);
  return (
    <>
      <nav aria-label="Main" className="space-y-0.5">
        <Link href="/dashboard" aria-current={pathname === "/dashboard" ? "page" : undefined} className={item(pathname === "/dashboard")}><Icon name="dashboard" />Dashboard</Link>
        <Link href="/projects/new" aria-current={pathname === "/projects/new" ? "page" : undefined} className={item(pathname === "/projects/new")}><Icon name="plus" />New assessment</Link>
      </nav>
      {others.length > 0 && (
        <nav aria-label="Projects" className="mt-5 border-t border-line pt-4">
          <p className="mb-1.5 px-2.5 text-[13px] text-muted">{currentId ? "Other projects" : "Projects"}</p>
          {others.map((p) => <Link key={p.id} href={`/projects/${p.id}`} className={item(false)}><span className="truncate">{p.name}</span>{p.isDemo && <span className="ml-auto text-[13px] font-normal text-muted">Demo</span>}</Link>)}
        </nav>
      )}
    </>
  );
}

export function AppNav({ projects }: { projects: Project[] }) {
  const pathname = usePathname();
  const menu = useRef<HTMLDialogElement>(null);
  const tabs = useRef<HTMLElement>(null);
  const currentId = pathname.match(/^\/projects\/([^/]+)/)?.[1];
  const current = projects.find((p) => p.id === currentId);
  const base = `/projects/${currentId}`;
  const isActive = (path: string) => (path === "" ? pathname === base : pathname.startsWith(base + path));

  useEffect(() => {
    menu.current?.close();
    const active = tabs.current?.querySelector<HTMLElement>("[aria-current]");
    if (active && tabs.current) tabs.current.scrollLeft = active.offsetLeft - 16;
  }, [pathname]);

  return (
    <>
      <aside className="no-print sticky top-0 hidden h-dvh flex-col overflow-y-auto border-r border-line bg-white px-3 py-5 lg:flex">
        <Link href="/" aria-label="Quorent home" className="mb-7 flex px-2.5"><Logo className="h-6" /></Link>
        {current && (
          <nav aria-label="Project" className="mb-5 border-b border-line pb-5">
            <div className="mb-3 px-2.5">
              <p className="truncate text-[13px] text-muted">{current.customerName}</p>
              <p className="text-sm leading-snug font-semibold">{current.name}</p>
            </div>
            <div className="space-y-0.5">
              {SECTIONS.map(([path, label, icon]) => <Link key={path} href={base + path} aria-current={isActive(path) ? "page" : undefined} className={item(isActive(path))}><Icon name={icon} />{label}</Link>)}
            </div>
          </nav>
        )}
        <MainLinks pathname={pathname} projects={projects} currentId={current?.id} />
        <p className="mt-auto px-2.5 pt-8 text-[13px] leading-snug text-muted">Running on this computer. Files stay here unless you authorise an extraction.</p>
      </aside>

      <div className="no-print sticky top-0 z-30 border-b border-line bg-white/95 backdrop-blur-sm lg:hidden">
        <div className="flex h-14 items-center justify-between px-4">
          <Link href="/" aria-label="Quorent home" className="flex"><Logo className="h-6" /></Link>
          <button type="button" aria-label="Open menu" aria-haspopup="dialog" onClick={() => menu.current?.showModal()} className="-mr-2 flex size-11 items-center justify-center rounded-control hover:bg-hover"><Icon name="menu" className="size-5" /></button>
        </div>
        {current && (
          <nav ref={tabs} aria-label="Project" className="relative flex gap-1 overflow-x-auto px-2 [scrollbar-width:none]">
            {SECTIONS.map(([path, label]) => (
              <Link key={path} href={base + path} aria-current={isActive(path) ? "page" : undefined}
                className={`flex min-h-11 shrink-0 items-center border-b-2 px-3 text-sm transition-colors duration-150 ${isActive(path) ? "border-brand font-semibold text-brand-hover" : "border-transparent font-medium text-muted"}`}>{label}</Link>
            ))}
          </nav>
        )}
      </div>
      <dialog ref={menu} aria-label="Menu" onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}
        className="modal mr-0 ml-auto h-dvh max-h-none w-[min(20rem,88vw)] border-l border-line bg-white p-0 text-ink">
        <div className="min-h-full p-4">
          <div className="mb-4 flex items-center justify-between"><Logo className="h-6" />
            <button type="button" aria-label="Close menu" onClick={() => menu.current?.close()} className="-mr-1 flex size-11 items-center justify-center rounded-control hover:bg-hover"><Icon name="close" className="size-5" /></button>
          </div>
          <MainLinks pathname={pathname} projects={projects} currentId={current?.id} />
        </div>
      </dialog>
    </>
  );
}
