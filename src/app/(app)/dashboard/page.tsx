import type { Metadata } from "next";
import Link from "next/link";
import { loadDemo } from "@/app/actions";
import { ActionForm } from "@/components/form";
import { buttonClass } from "@/components/styles";
import { Empty, Figure, Money, Panel, Tag } from "@/components/ui";
import { formatDate, formatTimestamp } from "@/lib/dates";
import { listProjects } from "@/server/services/projects";

export const metadata: Metadata = { title: "Dashboard" };

export default function Dashboard() {
  const projects = listProjects();
  const currencies = [...new Set(projects.map((p) => p.currency))].sort();
  const sum = (pick: (p: (typeof projects)[number]) => number, currency?: string) =>
    projects.filter((p) => !currency || p.currency === currency).reduce((total, p) => total + pick(p), 0);
  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-serif text-3xl font-medium">Dashboard</h1>
        <div className="flex flex-wrap items-start gap-2">
          {!projects.some((p) => p.isDemo) && <ActionForm action={loadDemo} submit="Load demo project" pendingLabel="Loading demo…" tone="secondary" />}
          <Link href="/projects/new" className={buttonClass()}>New assessment</Link>
        </div>
      </div>

      {currencies.map((currency) => (
        <Panel key={currency} title={currencies.length > 1 ? `Billing discrepancies in ${currency}` : "Billing discrepancies"} description="Across all assessments, including demo data. Only calculated differences count. Dismissed findings are left out.">
          <dl className="grid gap-6 sm:grid-cols-3">
            <Figure label="Potential" tone="caution" minor={sum((p) => p.totals.potentialMinor, currency)} currency={currency} note="Awaiting a decision" />
            <Figure label="Confirmed" tone="positive" minor={sum((p) => p.totals.confirmedMinor, currency)} currency={currency} note="Confirmed by a reviewer, not yet resolved" />
            <Figure label="Resolved" minor={sum((p) => p.totals.resolvedMinor, currency)} currency={currency} note="Invoiced or otherwise settled" />
          </dl>
        </Panel>
      ))}
      {projects.length > 0 && (
        <p className="text-sm">
          <strong>{sum((p) => p.totals.needsReview)}</strong> findings need review. <strong>{sum((p) => p.totals.reviewed)}</strong> reviewed, of which <strong>{sum((p) => p.totals.resolved)}</strong> resolved.
        </p>
      )}

      <Panel title="Assessments" description={projects.length ? "Most recently changed first." : undefined} flush>
        {projects.length === 0 ? (
          <Empty title="No assessments yet">Load the demo to see a complete reconciliation, or create an assessment for your own project.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="table min-w-[760px]">
              <thead><tr><th>Project</th><th>Period</th><th>Last reconciled</th><th className="right">Potential</th><th className="right">Confirmed</th><th className="right">Resolved</th><th className="right">To review</th></tr></thead>
              <tbody>
                {projects.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <Link className="link" href={`/projects/${p.id}`}>{p.name}</Link>
                      <div className="text-muted">{p.customerName} {p.isDemo && <Tag>Demo data</Tag>}</div>
                    </td>
                    <td className="whitespace-nowrap">{formatDate(p.periodStart)}<br />to {formatDate(p.periodEnd)}</td>
                    <td>{p.lastRunAt ? formatTimestamp(p.lastRunAt) : "Not yet"}{p.stale && <div><Tag tone="caution">Out of date</Tag></div>}</td>
                    <td className="right"><Money minor={p.totals.potentialMinor} currency={p.currency} /></td>
                    <td className="right"><Money minor={p.totals.confirmedMinor} currency={p.currency} /></td>
                    <td className="right"><Money minor={p.totals.resolvedMinor} currency={p.currency} /></td>
                    <td className="right num">{p.totals.needsReview}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </main>
  );
}
