import type { Metadata } from "next";
import Link from "next/link";
import { reconcileProject } from "@/app/actions";
import { ActionForm } from "@/components/form";
import { buttonClass } from "@/components/styles";
import { Icon } from "@/components/icons";
import { StaleNotice } from "@/components/stale";
import { Empty, Field, Figure, FindingTag, Money, Notice, Options, PageHeader, Panel, ReviewTag, Tag } from "@/components/ui";
import { FINDING_LABEL, REVIEW_LABEL } from "@/lib/labels";
import { parseMoney } from "@/lib/money";
import { isMonetary, totalFindings } from "@/lib/review";
import { listCitations, listFindings, type FindingRow } from "@/server/services/findings";
import { getProject, reconciliationState } from "@/server/services/projects";
import { orNotFound } from "../load";

export const metadata: Metadata = { title: "Findings" };
type Props = { params: Promise<{ projectId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

const SOURCE_LABEL: Record<string, string> = { "Contract terms": "Contract", "Amendment terms": "Change order", "Acceptance evidence": "Acceptance", "Delivery evidence": "Delivery", "Invoice line": "Invoice" };

export default async function Findings({ params, searchParams }: Props) {
  const { projectId } = await params;
  const query = await searchParams;
  const one = (key: string) => (typeof query[key] === "string" ? query[key] : "");
  const project = orNotFound(() => getProject(projectId));
  const { run, stale } = reconciliationState(projectId, project);
  const all = listFindings(projectId);
  const current = all.filter((f) => f.isCurrent);
  const totals = totalFindings(all);
  const minimum = one("min") ? parseMoney(one("min"), project.currency) : null;
  const shown = current.filter((f) => (!one("type") || f.type === one("type")) && (!one("status") || f.reviewStatus === one("status"))
    && (!minimum?.ok || (f.differenceMinor ?? 0) >= minimum.minor));
  const citations = Map.groupBy(listCitations(projectId), (c) => c.findingId);
  const filtered = one("type") || one("status") || one("min");

  const table = (rows: FindingRow[], amount: string, empty: string) => rows.length === 0 ? <p className="px-4 py-5 text-sm text-muted sm:px-6">{filtered ? "No findings match these filters." : empty}</p> : (
    <ul>
      {rows.map((f) => {
        const sources = [...new Set((citations.get(f.id) ?? []).map((c) => SOURCE_LABEL[c.role] ?? c.role))];
        const monetary = isMonetary(f.type);
        return (
          <li key={f.id} className="group relative grid gap-x-8 gap-y-3 border-b border-line px-4 py-5 transition-colors duration-150 last:border-0 hover:bg-hover sm:grid-cols-[1fr_9.5rem] sm:px-6">
            <div className="min-w-0">
              <div className="mb-2 flex flex-wrap items-center gap-2"><ReviewTag status={f.reviewStatus} /><FindingTag type={f.type} /></div>
              <Link className="text-base font-semibold transition-colors duration-150 group-hover:text-brand-hover after:absolute after:inset-0" href={`/projects/${projectId}/findings/${f.id}`}>{f.title}</Link>
              <p className="mt-1 max-w-2xl text-sm text-muted">{f.summary}</p>
              {sources.length > 0 && <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-muted">{sources.map((x) => <span key={x} className="inline-flex items-center gap-1"><Icon name="documents" className="size-3.5 text-brand" />{x}</span>)}</p>}
            </div>
            <div className="sm:text-right">
              <Money minor={f.differenceMinor} currency={project.currency} empty="No amount" className={monetary ? "text-[1.375rem] leading-7 font-semibold tracking-[-0.025em] text-ink" : "text-base font-medium text-muted"} />
              <div className="text-[13px] text-muted">{amount}</div>
              <span aria-hidden="true" className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-brand">{f.reviewStatus === "needs_review" && !stale ? "Review" : "Open"}<Icon name="arrow" className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" /></span>
            </div>
          </li>
        );
      })}
    </ul>
  );

  return (
    <>
      <PageHeader title="Findings" description="Each one is a question for a person to answer. Potential amounts are not money owed or received."
        actions={<ActionForm action={reconcileProject} hidden={{ projectId }} submit={run ? "Run reconciliation again" : "Run reconciliation"} pendingLabel="Reconciling…" tone={run && !stale ? "secondary" : "primary"} />} />
      {!run ? <Panel><Empty icon="findings" title="Not yet reconciled">Nothing is calculated until you run the reconciliation. <Link className="link" href={`/projects/${projectId}`}>See what is left to review first</Link>.</Empty></Panel> : (
        <>
          <StaleNotice projectId={projectId} rerun={false} />
          <Panel title="Missed billing" actions={stale && <Tag tone="caution">Out of date</Tag>}>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-6 md:grid-cols-[1.5fr_1fr_1fr_1fr] md:items-end">
              <div className="col-span-2 md:order-first md:col-span-1"><Figure label="Potential" tone="caution" size="lg" minor={totals.potentialMinor} currency={project.currency} note="Awaiting a decision" /></div>
              <Figure label="Total identified" minor={totals.identifiedMinor} currency={project.currency} note="Excludes dismissed" />
              <Figure label="Confirmed" tone="accent" minor={totals.confirmedMinor} currency={project.currency} note="Confirmed by a reviewer" />
              <Figure label="Resolved" minor={totals.resolvedMinor} currency={project.currency} note="Invoiced or settled" />
            </dl>
          </Panel>
          <form className="grid items-end gap-3 rounded-panel border border-line bg-white p-4 sm:grid-cols-[1fr_1fr_1fr_auto_auto] sm:px-6" aria-label="Filter findings">
            <Field label="Type"><select className="field" name="type" defaultValue={one("type")}><option value="">All types</option><Options labels={FINDING_LABEL} /></select></Field>
            <Field label="Review status"><select className="field" name="status" defaultValue={one("status")}><option value="">All statuses</option><Options labels={REVIEW_LABEL} /></select></Field>
            <Field label="Minimum amount"><input className="field num" name="min" inputMode="decimal" defaultValue={one("min")} placeholder="0.00" /></Field>
            <button className={buttonClass("secondary")}>Apply filters</button>
            {filtered && <Link className="link py-2 text-sm" href={`/projects/${projectId}/findings`}>Clear</Link>}
          </form>
          {minimum && !minimum.ok && <Notice tone="danger">{minimum.error}</Notice>}
          <Panel title="Potentially missed billing" description="Terms, conditions and invoice coverage support each calculated difference." flush>{table(shown.filter((f) => isMonetary(f.type)), "Difference", "No missed billing was found in the records supplied.")}</Panel>
          <Panel title="Insufficient evidence" description="Not counted as missed billing. Something must be established first." flush>{table(shown.filter((f) => f.type === "insufficient_evidence"), "At issue, not counted", "No evidence gaps were found.")}</Panel>
          <Panel title="Scope exposure" description="Work that may be outside the contract, with no approved price. Not counted as missed billing." flush>{table(shown.filter((f) => f.type === "scope_exposure"), "Not counted", "No possible out-of-scope work was found.")}</Panel>
          {all.length > current.length && (
            <Panel title="No longer detected" description="Found by an earlier run. Kept for the record and not counted." flush>
              <ul>{all.filter((f) => !f.isCurrent).map((f) => <li key={f.id} className="border-b border-line px-5 py-2.5 text-sm last:border-0 sm:px-6"><Link className="link" href={`/projects/${projectId}/findings/${f.id}`}>{f.title}</Link></li>)}</ul>
            </Panel>
          )}
        </>
      )}
    </>
  );
}
