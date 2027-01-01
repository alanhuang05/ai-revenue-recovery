/**
 * The mark is a ring with a gap, and a tail that crosses it: the difference between what was earned and what was billed.
 * The wordmark is drawn from the same circle and stroke, so the two always match.
 * Static copies for use outside the app are in public/brand, written by scripts/build-brand-assets.ts.
 */
export const MARK = {
  ring: "M18.3 24.5A10 10 0 1 1 24.5 18.3",
  tail: "M17.2 17.2 27.6 27.6",
  stroke: 4,
};

/** Each letter is a stroked path on a 20-unit x-height circle grid. Baseline 27, x-height 9. */
export const WORDMARK = {
  width: 142,
  stroke: 3.4,
  paths: [
    "M19.3 18A7.3 7.3 0 1 1 4.7 18A7.3 7.3 0 1 1 19.3 18M19.3 9.2V33.4", // q
    "M26.4 9.2V19.4A6 6 0 0 0 38.4 19.4V9.2M38.4 9.2V26.8", // u
    "M59.9 18A7.3 7.3 0 1 1 45.3 18A7.3 7.3 0 1 1 59.9 18", // o
    "M67 9.2V26.8M67 17.4A6.6 6.6 0 0 1 75.2 11", // r
    "M78.9 18.3H92.9A7.3 7.3 0 1 0 90.8 23.4", // e
    "M100.2 9.2V26.8M100.2 16.9A6 6 0 0 1 112.2 16.9V26.8", // n
    "M121.4 4.4V21.2A4 4 0 0 0 125.4 25.2H128.6M116.6 10.8H128.4", // t
  ],
};

export function Mark({ className = "size-7", onDeep = false }: { className?: string; onDeep?: boolean }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" strokeWidth={MARK.stroke} aria-hidden="true" className={className}>
      <path d={MARK.ring} stroke={onDeep ? "#ffffff" : "#12323d"} />
      <path d={MARK.tail} stroke={onDeep ? "#5cc6cf" : "#087e89"} />
    </svg>
  );
}

export function Logo({ onDeep = false, className = "h-7" }: { onDeep?: boolean; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <Mark onDeep={onDeep} className="h-full w-auto" />
      <svg viewBox={`3 0 ${WORDMARK.width - 11} 36`} fill="none" stroke={onDeep ? "#ffffff" : "#12323d"} strokeWidth={WORDMARK.stroke} role="img" aria-label="Quorent" className="h-full w-auto">
        {WORDMARK.paths.map((d) => <path key={d} d={d} />)}
      </svg>
    </span>
  );
}
