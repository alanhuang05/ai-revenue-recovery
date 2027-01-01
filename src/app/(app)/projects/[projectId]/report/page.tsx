import type { Metadata } from "next";
import Link from "next/link";
import { reconcileProject } from "@/app/actions";
import { ActionForm, PrintButton } from "@/components/form";
import { buttonClass } from "@/components/styles";
import { Logo } from "@/components/brand/logo";
import { Icon } from "@/components/icons";
import { Empty, Figure, Money, PageHeader, Panel, PositionTable, ReviewTag, Statement } from "@/components/ui";
import { formatDate, formatTimestamp } from "@/lib/dates";
import { withCurrentName } from "@/lib/brand";
import { CATEGORY_LABEL, COVERAGE_LABEL, FINDING_LABEL } from "@/lib/labels";
import { isMonetary, totalFindings } from "@/lib/review";
import type { CoverageStatus } from "@/lib/types";
import { listVersions } from "@/server/services/contracts";
import { listDocuments } from "@/server/services/documents";
import { listCitations, listFindings } from "@/server/services/findings";
import { getProject, reconciliationState } from "@/server/services/projects";
import { orNotFound } from "../load";

export const metadata: Metadata = { title: "Report" };

function Head({ children }: { children: React.ReactNode }) {
  return <h2 className="mt-11 mb-4 border-b print:mt-7 print:mb-3 border-ink/70 pb-2 text-lg font-semibold tracking-[-0.015em]">{children}</h2>;
}

export default async function Report({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const project = orNotFound(() => getProject(projectId));
  const { run, stale } = reconciliationState(projectId, project);
  if (!run?.details.summary) return <><PageHeader title="Report" /><Panel><Empty icon="report" title="Nothing to report yet"><Link className="link" href={`/projects/${projectId}`}>Run the reconciliation</Link> to produce a report.</Empty></Panel></>;
  const findings = listFindings(projectId).filter((f) => f.isCurrent && f.reviewStatus !== "dismissed");
  const dismissed = listFindings(projectId).filter((f) => f.isCurrent && f.reviewStatus === "dismissed");
  const citations = Map.groupBy(listCitations(projectId), (c) => c.findingId);
  const totals = totalFindings(findings);
  const { currency } = project;
  const { details } = run;
  const unexecuted = listVersions(projectId).filter((v) => v.executionStatus !== "executed");
  const detail = (f: (typeof findings)[number]) => (
    <article key={f.id} className="keep mb-5 border-b border-line pb-5 last:border-0">
      <div className="flex flex-wrap items-baseline justify-between gap-2"><h3 className="text-base font-semibold">{f.title}</h3>{f.differenceMinor !== null && <Money minor={f.differenceMinor} currency={currency} className={isMonetary(f.type) ? "text-lg font-semibold" : "text-muted"} />}</div>
      <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted"><ReviewTag status={f.reviewStatus} />{FINDING_LABEL[f.type]}{!isMonetary(f.type) && ", not counted"}</p>
      <p className="mt-2">{f.summary}</p>
      {isMonetary(f.type) && <p className="mt-1"><Money minor={f.expectedMinor} currency={currency} /> expected, <Money minor={f.invoicedMinor} currency={currency} /> invoiced, <strong><Money minor={f.differenceMinor} currency={currency} /> difference</strong></p>}
      {f.type === "insufficient_evidence" && <ul className="mt-1 list-disc pl-5">{f.missing.map((m) => <li key={m}>{m}</li>)}</ul>}
      <ul className="mt-2 space-y-1.5 text-sm">
        {(citations.get(f.id) ?? []).map((c) => <li key={c.id} className="border-l-2 border-brand/40 pl-3"><span className="text-muted">{c.role}, {[c.filename, c.location].filter(Boolean).join(", ")}{c.quote ? `${c.quoteVerified ? "" : " (quotation not found in source)"}:` : ", no quotation recorded"}</span>{c.quote && ` “${c.quote}”`}</li>)}
      </ul>
    </article>
  );
  const group = (title: string, rows: typeof findings, none: string) => <><Head>{title}</Head>{rows.length ? rows.map(detail) : <p>{none}</p>}</>;

  return (
    <>
      <div className="no-print"><PageHeader title="Report" description={stale ? "Run the reconciliation again to print or export this report." : "Use your browser's print window to save a PDF."}
        actions={stale ? <ActionForm action={reconcileProject} hidden={{ projectId, returnTo: "report" }} submit="Run reconciliation again" pendingLabel="Reconciling…" /> : <><a className={buttonClass("secondary")} href={`/api/projects/${projectId}/report.csv`} download><Icon name="download" className="size-4" />Export CSV</a><PrintButton /></>} /></div>
      {/* Repeats on every printed page, because the browser's own print command cannot be switched off. */}
      {stale && <p aria-hidden="true" className="stale-stamp">Out of date. Do not use.</p>}
      <article className="print-plain rounded-panel border border-line bg-white px-5 py-8 sm:px-12 sm:py-12">
        <header>
          <div className="mb-9 flex flex-wrap print:mb-6 items-center justify-between gap-3 border-b border-line pb-5"><Logo className="h-6" />{project.isDemo && <p className="text-sm text-muted">Synthetic demonstration data</p>}</div>
          {stale && (
            <div role="note" aria-label="Report status" className="mb-7 rounded-control border-2 border-caution bg-caution-tint px-5 py-4">
              <p className="text-lg font-semibold text-caution">Out of date. Do not share or rely on these amounts.</p>
              <p className="mt-1 text-sm">The project&apos;s records have changed since this reconciliation on {formatTimestamp(run.createdAt)}.</p>
            </div>
          )}
          <h2 className="text-3xl font-semibold tracking-[-0.03em]">Revenue assurance assessment</h2>
          <p className="mt-2 text-lg text-muted">{project.customerName}: {project.name}</p>
          <dl className="mt-5 grid gap-x-6 text-sm sm:grid-cols-[auto_1fr] sm:gap-y-1 [&>dd]:mb-2 sm:[&>dd]:mb-0">
            <dt className="text-muted">Assessment period</dt><dd>{formatDate(project.periodStart)} to {formatDate(project.periodEnd)}</dd>
            <dt className="text-muted">Invoice coverage</dt><dd>{COVERAGE_LABEL[(details.coverage?.status ?? "unknown") as CoverageStatus]}{details.coverage?.start && `, ${formatDate(details.coverage.start)} to ${formatDate(details.coverage.end)}`}. {details.coverage?.note}</dd>
            <dt className="text-muted">Reconciled</dt><dd>{formatTimestamp(run.createdAt, true)}{stale && ", before the latest changes"}</dd>
          </dl>
        </header>

        <Head>Summary</Head>
        <dl className="keep grid gap-5 sm:grid-cols-[1.4fr_1fr_1fr] sm:items-end">
          <Figure label="Potential, not yet confirmed" tone="caution" size="lg" minor={totals.potentialMinor} currency={currency} />
          <Figure label="Confirmed by a reviewer" tone="accent" minor={totals.confirmedMinor} currency={currency} />
          <Figure label="Resolved" minor={totals.resolvedMinor} currency={currency} />
        </dl>
        <p className="mt-4 max-w-2xl">Potential amounts are calculated from the documents supplied and have not been accepted by a reviewer. Evidence gaps and scope exposure are listed separately and are not part of any total.</p>

        <Head>Reconciliation statement</Head>
        <div className="keep max-w-xl"><Statement summary={details.summary!} currency={currency} caption="Reconciliation statement" /></div>
        <p className="mt-2 text-sm text-muted">Calculated before review decisions.</p>
        <div className="mt-6 border-t border-line"><PositionTable positions={details.positions ?? []} currency={currency} /></div>

        {group("Missed billing", findings.filter((f) => isMonetary(f.type)), "No missed billing was found in the records supplied.")}
        {group("Insufficient evidence", findings.filter((f) => f.type === "insufficient_evidence"), "No evidence gaps were found.")}
        {group("Scope exposure", findings.filter((f) => f.type === "scope_exposure"), "No possible out-of-scope work was found.")}
        {dismissed.length > 0 && <><Head>Dismissed</Head><ul className="list-disc pl-5">{dismissed.map((f) => <li key={f.id}>{f.title}</li>)}</ul></>}

        <Head>Documents reviewed</Head>
        <ul className="space-y-1">{listDocuments(projectId).map((d) => <li key={d.id}>{d.filename} <span className="text-muted">({CATEGORY_LABEL[d.category]}{d.parseStatus === "failed" ? ", could not be read" : ""})</span></li>)}</ul>
        {unexecuted.length > 0 && <p className="mt-3">Not confirmed as executed: {unexecuted.map((v) => v.label).join(", ")}.</p>}

        <Head>Assumptions and limitations</Head>
        <ul className="list-disc space-y-1 pl-5">{details.limitations?.map((l) => <li key={l}>{withCurrentName(l)}</li>)}<li>This report supports a commercial review. It is not legal, accounting or audit advice.</li></ul>
      </article>
    </>
  );
}
