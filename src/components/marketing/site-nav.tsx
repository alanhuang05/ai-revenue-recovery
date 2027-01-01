"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Logo } from "../brand/logo";
import { Icon } from "../icons";
import { buttonClass } from "../styles";

const LINKS = [["#product", "Product"], ["#how-it-works", "How it works"]] as const;

/** `demo` is the "Explore demo" form, passed in so the action stays with the page. */
export function SiteNav({ demo }: { demo: React.ReactNode }) {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <header className={`sticky top-0 z-40 border-b transition-[background-color,border-color] duration-200 ${scrolled || open ? "border-line bg-white/95 backdrop-blur-sm" : "border-transparent bg-canvas"}`}>
      <div className="mx-auto flex h-16 max-w-[82rem] items-center gap-8 px-5 sm:px-8">
        <Link href="/" aria-label="Quorent home" className="flex"><Logo className="h-7" /></Link>
        <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
          {LINKS.map(([href, label]) => <a key={href} href={href} className="flex min-h-10 items-center rounded-control px-3 text-[15px] font-medium text-muted transition-colors duration-150 hover:text-ink">{label}</a>)}
        </nav>
        <div className="ml-auto hidden items-center gap-3 md:flex">
          <Link href="/dashboard" className="flex min-h-10 items-center rounded-control px-3 text-[15px] font-medium transition-colors duration-150 hover:text-brand">Open workspace</Link>
          {demo}
        </div>
        <button type="button" aria-expanded={open} aria-controls="site-menu" aria-label={open ? "Close menu" : "Open menu"} onClick={() => setOpen(!open)} className="-mr-2.5 ml-auto flex size-11 items-center justify-center rounded-control hover:bg-hover md:hidden">
          <Icon name={open ? "close" : "menu"} className="size-5.5" />
        </button>
      </div>
      <div id="site-menu" inert={!open} className={`grid transition-[grid-template-rows,visibility] duration-250 md:hidden ${open ? "visible grid-rows-[1fr]" : "invisible grid-rows-[0fr]"}`}>
        <div className="overflow-hidden">
          <nav aria-label="Menu" className="border-t border-line px-5 pt-2 pb-5">
            {LINKS.map(([href, label]) => <a key={href} href={href} onClick={() => setOpen(false)} className="flex min-h-12 items-center border-b border-line text-base font-medium">{label}</a>)}
            <Link href="/dashboard" className={`${buttonClass("secondary", "lg")} mt-5 w-full`}>Open workspace</Link>
            <div className="mt-2.5 [&_button]:w-full">{demo}</div>
          </nav>
        </div>
      </div>
    </header>
  );
}
