import type { Metadata } from "next";
import Link from "next/link";
import { loadDemo } from "@/app/actions";
import { ActionForm } from "@/components/form";
import { buttonClass } from "@/components/styles";
import { Icon } from "@/components/icons";
import { Empty, Money, PageHeader, Panel, ReviewTotals, Tag } from "@/components/ui";
import { formatDate, formatTimestamp } from "@/lib/dates";
import { listProjects } from "@/server/services/projects";

export const metadata: Metadata = { title: "Dashboard" };

export default function Dashboard() {
  const projects = listProjects();
  const currencies = [...new Set(projects.map((p) => p.currency))].sort();
  const sum = (pick: (p: (typeof projects)[number]) => number, currency?: string) =>
    projects.filter((p) => !currency || p.currency === currency).reduce((total, p) => total + pick(p), 0);
  const toReview = sum((p) => p.totals.needsReview);
  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-8 sm:py-9">
      <PageHeader title="Dashboard" description={projects.length ? `${projects.length} ${projects.length === 1 ? "assessment" : "assessments"}. ${toReview ? `${toReview} ${toReview === 1 ? "finding needs" : "findings need"} a decision.` : "No findings are waiting for a decision."}` : "Compare what was agreed, delivered and invoiced, one project at a time."}
        actions={<>
          {!projects.some((p) => p.isDemo) && <ActionForm action={loadDemo} submit="Load demo project" pendingLabel="Loading demo…" tone="secondary" />}
          <Link href="/projects/new" className={buttonClass()}><Icon name="plus" className="size-4" />New assessment</Link>
        </>} />

      {currencies.map((currency) => (
        <Panel key={currency} title={currencies.length > 1 ? `Billing discrepancies in ${currency}` : "Billing discrepancies"} description="Across all assessments, including demo data. Only calculated differences count. Dismissed findings are left out.">
          <ReviewTotals potential={sum((p) => p.totals.potentialMinor, currency)} confirmed={sum((p) => p.totals.confirmedMinor, currency)} resolved={sum((p) => p.totals.resolvedMinor, currency)} currency={currency} />
        </Panel>
      ))}

      <Panel title="Assessments" description={projects.length ? "Most recently changed first." : undefined} flush>
        {projects.length === 0 ? (
          <Empty icon="overview" title="No assessments yet">Load the demo to see a complete reconciliation, or create an assessment for your own project.</Empty>
        ) : (
          <>
          <ul className="md:hidden">
            {projects.map((p) => (
              <li key={p.id} className="border-b border-line px-4 py-4 last:border-0">
                <div className="flex items-start justify-between gap-3"><Link className="link" href={`/projects/${p.id}`}>{p.name}</Link>{p.stale ? <Tag tone="caution">Out of date</Tag> : p.isDemo && <Tag>Demo data</Tag>}</div>
                <p className="text-sm text-muted">{p.customerName}</p>
                <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                  <div><dt className="text-muted">Potential</dt><dd><Money className={p.totals.potentialMinor ? "font-semibold text-caution" : ""} minor={p.totals.potentialMinor} currency={p.currency} /></dd></div>
                  <div><dt className="text-muted">Confirmed</dt><dd><Money className="font-semibold" minor={p.totals.confirmedMinor} currency={p.currency} /></dd></div>
                  <div><dt className="text-muted">To review</dt><dd className="num">{p.totals.needsReview}</dd></div>
                  <div><dt className="text-muted">Last reconciled</dt><dd>{p.lastRunAt ? formatTimestamp(p.lastRunAt) : "Not yet"}</dd></div>
                </dl>
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto md:block">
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
                    <td className="right"><Money minor={p.totals.potentialMinor} currency={p.currency} className={p.totals.potentialMinor ? "font-semibold text-caution" : "text-muted"} /></td>
                    <td className="right"><Money minor={p.totals.confirmedMinor} currency={p.currency} className={p.totals.confirmedMinor ? "font-semibold" : "text-muted"} /></td>
                    <td className="right"><Money minor={p.totals.resolvedMinor} currency={p.currency} className={p.totals.resolvedMinor ? "" : "text-muted"} /></td>
                    <td className="right num">{p.totals.needsReview}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </Panel>
    </main>
  );
}
