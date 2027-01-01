import type { Metadata } from "next";
import Link from "next/link";
import { loadDemo, reconcileProject } from "@/app/actions";
import { ActionForm } from "@/components/form";
import { buttonClass } from "@/components/styles";
import { Icon } from "@/components/icons";
import { Empty, Money, Notice, PageHeader, Panel, ReviewTotals, Tag } from "@/components/ui";
import { formatDate, formatTimestamp } from "@/lib/dates";
import { countsTowardsTotals, portfolioTotals } from "@/lib/portfolio";
import { listProjects, type ProjectListItem } from "@/server/services/projects";

export const metadata: Metadata = { title: "Dashboard" };

function ProjectRows({ projects }: { projects: ProjectListItem[] }) {
  return (
    <>
      <ul className="md:hidden">
        {projects.map((p) => (
          <li key={p.id} className="border-b border-line px-4 py-4 last:border-0">
            <div className="flex items-start justify-between gap-3"><Link className="link" href={`/projects/${p.id}`}>{p.name}</Link><span className="flex flex-wrap justify-end gap-1.5">{p.stale && <Tag tone="caution">Out of date</Tag>}{p.isDemo && <Tag>Demo data</Tag>}</span></div>
            <p className="text-sm text-muted">{p.customerName}</p>
            <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
              <div><dt className="text-muted">Potential</dt><dd><Money className={p.stale ? "text-muted" : p.totals.potentialMinor ? "font-semibold text-caution" : ""} minor={p.totals.potentialMinor} currency={p.currency} /></dd></div>
              <div><dt className="text-muted">Confirmed</dt><dd><Money className={p.stale ? "text-muted" : "font-semibold"} minor={p.totals.confirmedMinor} currency={p.currency} /></dd></div>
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
                <td className="right"><Money minor={p.totals.potentialMinor} currency={p.currency} className={p.stale ? "text-muted" : p.totals.potentialMinor ? "font-semibold text-caution" : "text-muted"} /></td>
                <td className="right"><Money minor={p.totals.confirmedMinor} currency={p.currency} className={p.stale ? "text-muted" : p.totals.confirmedMinor ? "font-semibold" : "text-muted"} /></td>
                <td className="right"><Money minor={p.totals.resolvedMinor} currency={p.currency} className={p.totals.resolvedMinor ? "" : "text-muted"} /></td>
                <td className="right num">{p.totals.needsReview}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

export default function Dashboard() {
  const all = listProjects();
  const real = all.filter((p) => !p.isDemo);
  const demo = all.filter((p) => p.isDemo);
  const stale = real.filter((p) => p.stale);
  const totals = portfolioTotals(all);
  const toReview = real.filter(countsTowardsTotals).reduce((n, p) => n + p.totals.needsReview, 0);
  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-8 sm:py-9">
      <PageHeader title="Dashboard" description={real.length ? `${real.length} ${real.length === 1 ? "assessment" : "assessments"}. ${toReview ? `${toReview} ${toReview === 1 ? "finding needs" : "findings need"} a decision.` : "No current findings are waiting for a decision."}` : "Compare what was agreed, delivered and invoiced, one project at a time."}
        actions={<Link href="/projects/new" className={buttonClass()}><Icon name="plus" className="size-4" />New assessment</Link>} />

      {stale.length > 0 && (
        <Notice tone="caution" title={`${stale.length} ${stale.length === 1 ? "assessment is" : "assessments are"} left out of the totals`}>
          <p>Records changed after the last reconciliation. Run it again to include {stale.length === 1 ? "it" : "them"}.</p>
          <ul className="mt-2 space-y-2">{stale.map((p) => <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-1"><Link className="link" href={`/projects/${p.id}`}>{p.name}</Link><ActionForm action={reconcileProject} hidden={{ projectId: p.id }} submit="Run again" pendingLabel="Reconciling…" size="sm" tone="secondary" label={`Run reconciliation again for ${p.name}`} /></li>)}</ul>
        </Notice>
      )}
      {totals.map((t) => (
        <Panel key={t.currency} title={totals.length > 1 ? `Billing discrepancies in ${t.currency}` : "Billing discrepancies"} description={`From ${t.assessments} up-to-date ${t.assessments === 1 ? "assessment" : "assessments"}. Only calculated differences count. Dismissed findings are left out.`}>
          <ReviewTotals potential={t.potentialMinor} confirmed={t.confirmedMinor} resolved={t.resolvedMinor} currency={t.currency} />
        </Panel>
      ))}

      <Panel title="Assessments" description={real.length ? "Most recently changed first." : undefined} flush>
        {real.length ? <ProjectRows projects={real} /> : (
          <Empty icon="overview" title="No assessments yet">
            <p>You need a fixed-fee contract, delivery and acceptance records, and an invoice export.</p>
            <p className="mt-3"><Link className="link" href="/projects/new">Create your first assessment</Link></p>
          </Empty>
        )}
      </Panel>

      <Panel title="Demonstration" description="Synthetic documents for a fictional customer. Never part of the totals above." flush={demo.length > 0}>
        {demo.length ? <ProjectRows projects={demo} /> : <ActionForm action={loadDemo} submit="Load demo project" pendingLabel="Loading demo…" tone="secondary" />}
      </Panel>
    </main>
  );
}
