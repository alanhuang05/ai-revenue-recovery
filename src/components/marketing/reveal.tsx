"use client";

import { useEffect, useRef } from "react";

/** Fades a block in once, the first time it is scrolled to. Without scripts, or with reduced motion, it is simply there. */
export function Reveal({ children, className = "", delay = 0 }: { children: React.ReactNode; className?: string; delay?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      node.dataset.visible = "";
      observer.disconnect();
    }, { rootMargin: "0px 0px -12% 0px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return <div ref={ref} className={`reveal ${className}`} style={delay ? { "--delay": `${delay}ms` } as React.CSSProperties : undefined}>{children}</div>;
}
