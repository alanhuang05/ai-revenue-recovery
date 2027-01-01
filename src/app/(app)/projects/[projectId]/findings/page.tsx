import type { Metadata } from "next";
import Link from "next/link";
import { reconcileProject } from "@/app/actions";
import { ActionForm } from "@/components/form";
import { buttonClass } from "@/components/styles";
import { Empty, Field, Figure, Money, Notice, Options, Panel, ReviewTag } from "@/components/ui";
import { FINDING_LABEL, REVIEW_LABEL } from "@/lib/labels";
import { parseMoney } from "@/lib/money";
import { isMonetary, totalFindings } from "@/lib/review";
import { listFindings, type FindingRow } from "@/server/services/findings";
import { getProject, latestReconciliation } from "@/server/services/projects";
import { orNotFound } from "../load";

export const metadata: Metadata = { title: "Findings" };
type Props = { params: Promise<{ projectId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function Findings({ params, searchParams }: Props) {
  const { projectId } = await params;
  const query = await searchParams;
  const one = (key: string) => (typeof query[key] === "string" ? query[key] : "");
  const project = orNotFound(() => getProject(projectId));
  const run = latestReconciliation(projectId);
  const all = listFindings(projectId);
  const current = all.filter((f) => f.isCurrent);
  const totals = totalFindings(all);
  const minimum = one("min") ? parseMoney(one("min"), project.currency) : null;
  const shown = current.filter((f) => (!one("type") || f.type === one("type")) && (!one("status") || f.reviewStatus === one("status"))
    && (!minimum?.ok || (f.differenceMinor ?? 0) >= minimum.minor));
  const filtered = one("type") || one("status") || one("min");

  const table = (rows: FindingRow[], amount: string, empty: string) => rows.length === 0 ? <p className="px-5 py-5 text-sm text-muted">{filtered ? "No findings match these filters." : empty}</p> : (
    <ul>
      {rows.map((f) => (
        <li key={f.id} className="grid gap-x-6 gap-y-1 border-b border-line px-4 py-3.5 last:border-0 sm:grid-cols-[1fr_auto_8.5rem] sm:items-start sm:px-5">
          <div>
            <Link className="link" href={`/projects/${projectId}/findings/${f.id}`}>{f.title}</Link>
            <p className="text-sm text-muted">{FINDING_LABEL[f.type]}. {f.summary}</p>
          </div>
          <div><ReviewTag status={f.reviewStatus} /></div>
          <div className="sm:text-right">
            <Money minor={f.differenceMinor} currency={project.currency} empty="No amount" className={isMonetary(f.type) ? "font-semibold text-navy" : "text-muted"} />
            <div className="text-[13px] text-muted">{amount}</div>
          </div>
        </li>
      ))}
    </ul>
  );

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h1 className="text-xl font-semibold">Findings</h1>
        <ActionForm action={reconcileProject} hidden={{ projectId }} submit={run ? "Run reconciliation again" : "Run reconciliation"} pendingLabel="Reconciling…" tone={run ? "secondary" : "primary"} />
      </div>
      {!run ? <Panel><Empty title="Not yet reconciled">Review the obligations, evidence and invoices, then run the reconciliation.</Empty></Panel> : (
        <>
          {run.inputsVersion !== project.inputsVersion && <Notice tone="caution" title="These results are out of date">The underlying records have changed. Run the reconciliation again.</Notice>}
          <Panel title="Missed billing">
            <dl className="grid gap-6 sm:grid-cols-4">
              <Figure label="Total identified" minor={totals.identifiedMinor} currency={project.currency} note="Excludes dismissed findings" />
              <Figure label="Potential" tone="caution" minor={totals.potentialMinor} currency={project.currency} note="Awaiting a decision" />
              <Figure label="Confirmed" tone="positive" minor={totals.confirmedMinor} currency={project.currency} note="Confirmed by a reviewer" />
              <Figure label="Resolved" minor={totals.resolvedMinor} currency={project.currency} note="Invoiced or settled" />
            </dl>
          </Panel>
          <form className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_1fr_auto_auto]" aria-label="Filter findings">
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
              <ul>{all.filter((f) => !f.isCurrent).map((f) => <li key={f.id} className="border-b border-line px-5 py-2.5 text-sm last:border-0"><Link className="link" href={`/projects/${projectId}/findings/${f.id}`}>{f.title}</Link></li>)}</ul>
            </Panel>
          )}
        </>
      )}
    </>
  );
}
