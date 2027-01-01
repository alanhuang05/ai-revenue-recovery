export default function Loading() {
  return (
    <div role="status" className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-8">
      <span className="sr-only">Loading…</span>
      <div aria-hidden="true" className="h-8 w-56 animate-pulse rounded-control bg-neutral-tint" />
      <div aria-hidden="true" className="h-40 animate-pulse rounded-panel border border-line bg-white" />
      <div aria-hidden="true" className="h-64 animate-pulse rounded-panel border border-line bg-white" />
    </div>
  );
}
