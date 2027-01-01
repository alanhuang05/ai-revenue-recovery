import Link from "next/link";
import { reconcileProject, removeProject, resetDemo } from "@/app/actions";
import { ActionForm } from "@/components/form";
import { Icon, type IconName } from "@/components/icons";
import { Money, Notice, PageHeader, Panel, PositionTable, ReviewTotals, Statement } from "@/components/ui";
import { formatDate, formatTimestamp } from "@/lib/dates";
import { withCurrentName } from "@/lib/brand";
import { COVERAGE_LABEL } from "@/lib/labels";
import { totalFindings } from "@/lib/review";
import { listObligations, listVersions } from "@/server/services/contracts";
import { listDocuments } from "@/server/services/documents";
import { listAcceptance, listDelivery } from "@/server/services/evidence";
import { listFindings } from "@/server/services/findings";
import { listImports, listInvoices } from "@/server/services/invoices";
import { getProject, latestReconciliation, listAudit } from "@/server/services/projects";
import { orNotFound } from "./load";

export default async function Overview({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const project = orNotFound(() => getProject(projectId));
  const base = `/projects/${projectId}`;
  const documents = listDocuments(projectId);
  const obligations = listObligations(projectId).filter((o) => o.reviewStatus !== "rejected");
  const evidence = [...listDelivery(projectId), ...listAcceptance(projectId)].filter((e) => e.reviewStatus !== "rejected");
  const imports = listImports(projectId);
  const invoices = listInvoices(projectId);
  const findings = listFindings(projectId);
  const totals = totalFindings(findings);
  const run = latestReconciliation(projectId);
  const stale = run && run.inputsVersion !== project.inputsVersion;
  const openTerms = obligations.filter((o) => o.reviewStatus === "needs_review").length;
  const openVersions = listVersions(projectId).filter((v) => v.executionStatus === "unknown").length;
  const openEvidence = evidence.filter((e) => e.reviewStatus === "needs_review").length;
  const failedDocs = documents.filter((d) => d.parseStatus === "failed").length;

  const steps: { icon: IconName; href: string; label: string; state: string; done: boolean }[] = [
    { icon: "documents", href: "/documents", label: "Documents", done: documents.length > 0 && !failedDocs, state: documents.length ? `${documents.length} uploaded${failedDocs ? `, ${failedDocs} could not be read` : ""}` : "None uploaded" },
    { icon: "obligations", href: "/obligations", label: "Obligations", done: obligations.length > 0 && !openTerms && !openVersions, state: obligations.length ? [`${obligations.length} recorded`, openTerms && `${openTerms} to review`, openVersions && `${openVersions} without confirmed execution`].filter(Boolean).join(", ") : "None recorded" },
    { icon: "evidence", href: "/evidence", label: "Evidence", done: evidence.length > 0 && !openEvidence, state: evidence.length ? [`${evidence.length} recorded`, openEvidence && `${openEvidence} to review`].filter(Boolean).join(", ") : "None recorded" },
    { icon: "invoices", href: "/invoices", label: "Invoices", done: imports.length > 0 && project.coverageStatus === "complete", state: imports.length ? `${invoices.length} imported. Coverage: ${COVERAGE_LABEL[project.coverageStatus].toLowerCase()}` : "None imported" },
    { icon: "findings", href: "/findings", label: "Findings", done: !!run && !stale && totals.needsReview === 0, state: run ? `${totals.needsReview} to review, ${totals.reviewed} reviewed${stale ? ". Out of date" : ""}` : "Not yet reconciled" },
  ];

  return (
    <>
      <PageHeader title={project.name} description={`${project.customerName}. ${formatDate(project.periodStart)} to ${formatDate(project.periodEnd)}.`}
        actions={<div>
          <ActionForm action={reconcileProject} hidden={{ projectId }} submit={run ? "Run reconciliation again" : "Run reconciliation"} pendingLabel="Reconciling…" disabled={!obligations.length} tone={run && !stale ? "secondary" : "primary"} />
          {!obligations.length && <p className="mt-1 text-sm text-muted">Add at least one contract obligation first.</p>}
        </div>} />
      {stale && <Notice tone="caution" title="These results are out of date">Documents, terms, evidence or invoices have changed since the last reconciliation. Run it again to update the findings.</Notice>}

      <Panel title="Assessment progress" description="Contracts, evidence and invoices each need a review before the findings can be relied on." flush>
        <ol className="grid md:grid-cols-5 md:divide-x md:divide-line">
          {steps.map((step) => (
            <li key={step.href} className="border-b border-line last:border-b-0 md:border-b-0">
              <Link href={base + step.href} className="group flex h-full items-start gap-3 px-4 py-4 transition-colors duration-150 hover:bg-hover sm:px-6 md:flex-col md:px-5 md:py-5">
                <span className={`flex size-9 shrink-0 items-center justify-center rounded-control ${step.done ? "bg-tint text-brand-hover" : "border border-control/50 bg-white text-muted"}`}><Icon name={step.icon} /></span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold group-hover:text-brand-hover">{step.label}</span>
                  <span className="block text-sm text-muted">{step.state}</span>
                </span>
                <span className={`inline-flex items-center gap-1 text-[13px] font-medium md:mt-auto ${step.done ? "text-positive" : "text-caution"}`}>{step.done ? <><Icon name="check" className="size-3.5" />Complete</> : "Open"}</span>
              </Link>
            </li>
          ))}
        </ol>
      </Panel>

      <div className="grid gap-6 lg:grid-cols-[1.25fr_1fr]">
        <Panel title="Missed billing" description="By review status. Only calculated differences count.">
          {run ? <ReviewTotals potential={totals.potentialMinor} confirmed={totals.confirmedMinor} resolved={totals.resolvedMinor} currency={project.currency} /> : <p className="text-muted">Nothing is calculated until you run the reconciliation.</p>}
          {run && <p className="mt-6 border-t border-line pt-4 text-sm"><Link className="link" href={`${base}/findings`}>{totals.needsReview ? `Review ${totals.needsReview} ${totals.needsReview === 1 ? "finding" : "findings"}` : "See all findings"}</Link></p>}
        </Panel>
        <Panel title="Reconciliation statement" description={run ? `Calculated ${formatTimestamp(run.createdAt)}, before review decisions.` : undefined}>
          {run?.details.summary ? (
            <>
              <Statement summary={run.details.summary} currency={project.currency} caption="Reconciliation statement" />
              {run.details.summary.unallocatedMinor !== 0 && <p className="mt-3 text-sm text-muted">A further <Money minor={run.details.summary.unallocatedMinor} currency={project.currency} /> was invoiced but is not matched to an obligation.</p>}
            </>
          ) : <p className="text-muted">Run the reconciliation to compare contracted value with invoices.</p>}
        </Panel>
      </div>

      {run?.details.positions && run.details.positions.length > 0 && (
        <Panel title="Position by obligation" description="What was agreed, what was invoiced, and what is left. Before review decisions." flush>
          <PositionTable positions={run.details.positions} currency={project.currency} />
        </Panel>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Engagement">
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">
            <dt className="text-muted">Customer</dt><dd>{project.customerName}</dd>
            <dt className="text-muted">Original contract value</dt><dd><Money minor={project.contractValueMinor} currency={project.currency} /></dd>
            <dt className="text-muted">Assessment period</dt><dd>{formatDate(project.periodStart)} to {formatDate(project.periodEnd)}</dd>
            <dt className="text-muted">Currency</dt><dd>{project.currency}</dd>
          </dl>
          <div className="mt-6 flex flex-wrap gap-3 border-t border-line pt-5">
            {project.isDemo && <ActionForm action={resetDemo} hidden={{ projectId }} submit="Reset demo" pendingLabel="Resetting…" tone="secondary" confirm={{ title: "Reset the demo project?", body: "Your review decisions and any changes in the demo project will be deleted, then the original demo will be loaded again." }} />}
            <ActionForm action={removeProject} hidden={{ projectId }} submit="Delete project" pendingLabel="Deleting…" tone="danger" confirm={{ title: "Delete this project?", body: "This permanently deletes its uploaded files, extracted text, invoices, findings and review history. It cannot be undone." }} />
          </div>
        </Panel>
        <Panel title="Recent activity" flush>
          <ul className="max-h-80 overflow-y-auto text-sm">
            {listAudit(projectId, 30).map((e) => (
              <li key={e.id} className="border-b border-line px-4 py-3 last:border-0 sm:px-6">
                {e.action}{e.detail && <span className="text-muted"> ({e.detail.replaceAll("_", " ")})</span>}
                <div className="text-[13px] text-muted">{withCurrentName(e.actor)}, {formatTimestamp(e.createdAt, true)}</div>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </>
  );
}
