/** One small outline set, drawn on a 20-unit grid. Always decorative: the text beside it carries the meaning. */
const PATHS = {
  dashboard: "M3 3.5h6v6H3zM11.5 3.5H17v3.5h-5.5zM11.5 9.5H17v7h-5.5zM3 12h6v4.5H3z",
  plus: "M10 4v12M4 10h12",
  overview: "M3.5 16.5h13M5.5 13.5v-4M10 13.5v-9M14.5 13.5V7",
  documents: "M5 2.5h6.5L15.5 6.5v11H5zM11.5 2.5v4h4M7.5 10.5h5M7.5 13.5h5",
  obligations: "M4 5h2M8.5 5H16M4 10h2M8.5 10H16M4 15h2M8.5 15H16",
  evidence: "M10 2.5l6 2.5v4.5c0 4-2.6 6.7-6 8-3.4-1.3-6-4-6-8V5zM7.5 10l1.8 1.8 3.4-3.6",
  invoices: "M4.5 2.5h11v15l-2.2-1.5-1.7 1.5-1.6-1.5-1.6 1.5-1.7-1.5-2.2 1.5zM7.5 6.5h5M7.5 10h5",
  findings: "M8.8 3.3a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11M12.9 12.8l4 4M8.8 6.3v2.9M8.8 11.3v.100",
  report: "M4 3h12v14H4zM7 12.5v-2M10 12.5v-5M13 12.5V9",
  check: "M4.5 10.5l3.5 3.5 7.5-8",
  arrow: "M4 10h12M11.5 5.5 16 10l-4.5 4.5",
  chevron: "M7.5 5l5 5-5 5",
  menu: "M3 6h14M3 10h14M3 14h14",
  close: "M5 5l10 10M15 5L5 15",
  alert: "M10 3l7.5 13.5h-15zM10 8.5v3.5M10 14v.100",
  info: "M10 2.8a7.2 7.2 0 1 1 0 14.4 7.2 7.2 0 0 1 0-14.4M10 9.3v4M10 6.7v.100",
  upload: "M10 13V4M6.3 7.5 10 3.8l3.7 3.7M3.5 13v3.5h13V13",
  pause: "M7 5v10M13 5v10",
  play: "M6.5 4.5v11l9-5.5z",
  replay: "M4 10a6 6 0 1 0 2-4.5M6.3 2.5v3.3h3.3",
  download: "M10 3.5V12M6.3 8.8 10 12.5l3.7-3.7M3.5 13v3.5h13V13",
  link: "M8.5 11.5l3-3M7.5 9.5 5.3 11.7a2.5 2.5 0 0 0 3.5 3.5L11 13M9 7l2.2-2.2a2.5 2.5 0 0 1 3.5 3.5L12.5 10.5",
} as const;
export type IconName = keyof typeof PATHS;
export function Icon({ name, className = "size-4.5" }: { name: IconName; className?: string }) {
  return <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`shrink-0 ${className}`}><path d={PATHS[name]} /></svg>;
}
