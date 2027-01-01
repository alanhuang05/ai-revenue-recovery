import type { Metadata } from "next";
import Link from "next/link";
import { PrintButton } from "@/components/form";
import { buttonClass } from "@/components/styles";
import { Empty, Figure, Money, Notice, Panel, ReviewTag, Statement } from "@/components/ui";
import { formatDate, formatTimestamp } from "@/lib/dates";
import { CATEGORY_LABEL, COVERAGE_LABEL, FINDING_LABEL } from "@/lib/labels";
import type { PositionState } from "@/lib/reconcile";
import { isMonetary, totalFindings } from "@/lib/review";
import type { CoverageStatus } from "@/lib/types";
import { listVersions } from "@/server/services/contracts";
import { listDocuments } from "@/server/services/documents";
import { listCitations, listFindings } from "@/server/services/findings";
import { getProject, latestReconciliation } from "@/server/services/projects";
import { orNotFound } from "../load";

export const metadata: Metadata = { title: "Report" };
const STATE: Record<PositionState, string> = { billed: "Invoiced in full", overbilled: "Over-invoiced", discrepancy: "Discrepancy", needs_evidence: "Needs evidence", not_yet_invoiceable: "Not yet invoiceable" };

function Head({ children }: { children: React.ReactNode }) {
  return <h2 className="mt-10 mb-3 border-b border-navy pb-1 font-serif text-xl font-medium">{children}</h2>;
}

export default async function Report({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const project = orNotFound(() => getProject(projectId));
  const run = latestReconciliation(projectId);
  if (!run?.details.summary) return <><h1 className="text-xl font-semibold">Report</h1><Panel><Empty title="Nothing to report yet"><Link className="link" href={`/projects/${projectId}`}>Run the reconciliation</Link> to produce a report.</Empty></Panel></>;
  const findings = listFindings(projectId).filter((f) => f.isCurrent && f.reviewStatus !== "dismissed");
  const dismissed = listFindings(projectId).filter((f) => f.isCurrent && f.reviewStatus === "dismissed");
  const citations = Map.groupBy(listCitations(projectId), (c) => c.findingId);
  const totals = totalFindings(findings);
  const { currency } = project;
  const { details } = run;
  const unexecuted = listVersions(projectId).filter((v) => v.executionStatus !== "executed");
  const detail = (f: (typeof findings)[number]) => (
    <article key={f.id} className="keep mb-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2"><h3 className="font-semibold">{f.title}</h3><ReviewTag status={f.reviewStatus} /></div>
      <p className="text-sm text-muted">{FINDING_LABEL[f.type]}</p>
      <p className="mt-1">{f.summary}</p>
      {isMonetary(f.type) && <p className="mt-1"><Money minor={f.expectedMinor} currency={currency} /> expected, <Money minor={f.invoicedMinor} currency={currency} /> invoiced, <strong><Money minor={f.differenceMinor} currency={currency} /> difference</strong></p>}
      {f.type === "insufficient_evidence" && <ul className="mt-1 list-disc pl-5">{f.missing.map((m) => <li key={m}>{m}</li>)}</ul>}
      <ul className="mt-2 space-y-1.5 text-sm">
        {(citations.get(f.id) ?? []).map((c) => <li key={c.id} className="border-l-2 border-[#9aa5b8] pl-3"><span className="text-muted">{c.role}, {[c.filename, c.location].filter(Boolean).join(", ")}{c.quoteVerified ? "" : " (quotation not found in source)"}:</span> “{c.quote ?? "No quotation recorded"}”</li>)}
      </ul>
    </article>
  );
  const group = (title: string, rows: typeof findings, none: string) => <><Head>{title}</Head>{rows.length ? rows.map(detail) : <p>{none}</p>}</>;

  return (
    <>
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">Use your browser&apos;s print window to save a PDF.</p>
        <div className="flex flex-wrap gap-2"><a className={buttonClass("secondary")} href={`/api/projects/${projectId}/report.csv`} download>Export CSV</a><PrintButton /></div>
      </div>
      {run.inputsVersion !== project.inputsVersion && <Notice tone="caution" title="This report is out of date">Records have changed since the last reconciliation. Run it again before sharing this report.</Notice>}
      <article className="print-plain rounded border border-line bg-white px-5 py-8 sm:px-10">
        <header>
          <p className="text-sm text-muted">RevenueLens assessment{project.isDemo && ". Synthetic demonstration data"}</p>
          <h1 className="mt-1 font-serif text-3xl font-medium">Revenue assurance assessment</h1>
          <p className="mt-1 text-lg">{project.customerName}: {project.name}</p>
          <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 text-sm">
            <dt className="text-muted">Assessment period</dt><dd>{formatDate(project.periodStart)} to {formatDate(project.periodEnd)}</dd>
            <dt className="text-muted">Invoice coverage</dt><dd>{COVERAGE_LABEL[(details.coverage?.status ?? "unknown") as CoverageStatus]}{details.coverage?.start && `, ${formatDate(details.coverage.start)} to ${formatDate(details.coverage.end)}`}. {details.coverage?.note}</dd>
            <dt className="text-muted">Reconciled</dt><dd>{formatTimestamp(run.createdAt)}</dd>
          </dl>
        </header>

        <Head>Summary</Head>
        <dl className="keep grid gap-5 sm:grid-cols-3">
          <Figure label="Potential, not yet confirmed" tone="caution" minor={totals.potentialMinor} currency={currency} />
          <Figure label="Confirmed by a reviewer" tone="positive" minor={totals.confirmedMinor} currency={currency} />
          <Figure label="Resolved" minor={totals.resolvedMinor} currency={currency} />
        </dl>
        <p className="mt-4 max-w-2xl">Potential amounts are calculated from the documents supplied and have not been accepted by a reviewer. Evidence gaps and scope exposure are listed separately and are not part of any total.</p>

        <Head>Reconciliation statement</Head>
        <div className="keep max-w-xl"><Statement summary={details.summary!} currency={currency} caption="Reconciliation statement" /></div>
        <p className="mt-2 text-sm text-muted">Calculated before review decisions.</p>
        <div className="mt-5 overflow-x-auto">
          <table className="table min-w-[600px]">
            <thead><tr><th>Obligation</th><th>Position</th><th className="right">Contracted</th><th className="right">Invoiced</th><th className="right">Remaining</th></tr></thead>
            <tbody>{details.positions?.map((p) => <tr key={p.obligationId}><td>{p.ref}: {p.description}</td><td>{STATE[p.state]}</td><td className="right"><Money minor={p.expectedMinor} currency={currency} empty="Unknown" /></td><td className="right"><Money minor={p.invoicedMinor} currency={currency} /></td><td className="right"><Money minor={p.remainingMinor} currency={currency} empty="Unknown" /></td></tr>)}</tbody>
          </table>
        </div>

        {group("Missed billing", findings.filter((f) => isMonetary(f.type)), "No missed billing was found in the records supplied.")}
        {group("Insufficient evidence", findings.filter((f) => f.type === "insufficient_evidence"), "No evidence gaps were found.")}
        {group("Scope exposure", findings.filter((f) => f.type === "scope_exposure"), "No possible out-of-scope work was found.")}
        {dismissed.length > 0 && <><Head>Dismissed</Head><ul className="list-disc pl-5">{dismissed.map((f) => <li key={f.id}>{f.title}</li>)}</ul></>}

        <Head>Documents reviewed</Head>
        <ul className="space-y-1">{listDocuments(projectId).map((d) => <li key={d.id}>{d.filename} <span className="text-muted">({CATEGORY_LABEL[d.category]}{d.parseStatus === "failed" ? ", could not be read" : ""})</span></li>)}</ul>
        {unexecuted.length > 0 && <p className="mt-3">Not confirmed as executed: {unexecuted.map((v) => v.label).join(", ")}.</p>}

        <Head>Assumptions and limitations</Head>
        <ul className="list-disc space-y-1 pl-5">{details.limitations?.map((l) => <li key={l}>{l}</li>)}<li>This report supports a commercial review. It is not legal, accounting or audit advice.</li></ul>
      </article>
    </>
  );
}
