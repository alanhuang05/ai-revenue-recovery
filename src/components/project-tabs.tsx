"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

const TABS = [["", "Overview"], ["/documents", "Documents"], ["/obligations", "Obligations"], ["/evidence", "Evidence"], ["/invoices", "Invoices"], ["/findings", "Findings"], ["/report", "Report"]] as const;

export function ProjectTabs({ base }: { base: string }) {
  const pathname = usePathname();
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    const active = nav.current?.querySelector<HTMLElement>("[aria-current]");
    if (active && nav.current) nav.current.scrollLeft = active.offsetLeft - nav.current.offsetLeft - 16;
  }, [pathname]);
  return (
    <nav ref={nav} aria-label="Project" className="no-print -mb-px flex gap-1 overflow-x-auto">
      {TABS.map(([path, label]) => {
        const active = path === "" ? pathname === base : pathname.startsWith(base + path);
        return (
          <Link key={path} href={base + path} aria-current={active ? "page" : undefined}
            className={`shrink-0 border-b-2 px-3 py-2.5 text-sm font-medium ${active ? "border-navy text-navy" : "border-transparent text-muted hover:text-navy"}`}>
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
