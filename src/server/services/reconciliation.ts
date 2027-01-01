import "server-only";
import { and, eq } from "drizzle-orm";
import { BRAND } from "@/lib/brand";
import { formatMoney } from "@/lib/money";
import { reconcile, type Citation, type ReconcileInput } from "@/lib/reconcile";
import { getDb } from "@/server/db/client";
import { analysisRuns, findingCitations, findingReviews, findings } from "@/server/db/schema";
import { UserError } from "@/server/errors";
import { listObligations, listVersions } from "./contracts";
import { getSections } from "./documents";
import { listAcceptance, listDelivery, listLinks } from "./evidence";
import { listImports, listInvoices } from "./invoices";
import { audit, requireProject } from "./shared";

/** Loads one project's records into the shape the pure engine expects. */
export function loadReconcileInput(projectId: string): ReconcileInput {
  const project = requireProject(projectId);
  const obligations = listObligations(projectId);
  const imports = listImports(projectId);
  // A record with an unverified quotation supports a finding only once a person has confirmed it.
  const usable = (r: { quoteVerified: boolean; reviewStatus: string }) => r.quoteVerified || r.reviewStatus === "confirmed";
  return {
    currency: project.currency, periodStart: project.periodStart, periodEnd: project.periodEnd,
    coverage: {
      status: project.coverageStatus, start: project.coverageStart, end: project.coverageEnd, importCount: imports.length,
      unresolvedImports: imports.filter((i) => i.status !== "complete" && !i.acknowledgedNote).length,
    },
    versions: listVersions(projectId).map((v) => ({ id: v.id, label: v.label, isAmendment: v.kind === "amendment", executionStatus: v.executionStatus, effectiveDate: v.effectiveDate })),
    obligations: obligations.map(({ id, ref, description, versionId, trigger, amountMinor, currency, dueDate, reviewStatus }) =>
      ({ id, ref, description, versionId, trigger, amountMinor, currency, dueDate, reviewStatus })),
    amendments: obligations.flatMap((o) => (o.amendment ? [{ obligationId: o.id, changeType: o.amendment.changeType, targetObligationId: o.amendment.targetObligationId }] : [])),
    deliveries: listDelivery(projectId).filter((d) => d.reviewStatus !== "rejected")
      .map((d) => ({ id: d.id, title: d.title, date: d.date, status: d.status, scope: d.scope, usable: usable(d), confirmed: d.reviewStatus === "confirmed" })),
    acceptances: listAcceptance(projectId).filter((a) => a.reviewStatus !== "rejected")
      .map((a) => ({ id: a.id, title: a.title, date: a.date, decision: a.decision, usable: usable(a), confirmed: a.reviewStatus === "confirmed" })),
    lines: listInvoices(projectId).flatMap((i) => i.lines.map((l) => ({
      id: l.id, invoiceNumber: i.number, invoiceDate: i.invoiceDate, description: l.description, amountMinor: l.amountMinor,
      currency: i.currency, invoiceStatus: i.status, excluded: l.excluded, unrelated: l.unrelated,
    }))),
    links: listLinks(projectId).map((l) => ({
      obligationId: l.obligationId, kind: l.deliveryId ? "delivery" as const : l.acceptanceId ? "acceptance" as const : "invoice_line" as const,
      targetId: (l.deliveryId ?? l.acceptanceId ?? l.invoiceLineId)!, status: l.status, allocatedMinor: l.allocatedMinor,
    })),
  };
}

export function runReconciliation(projectId: string) {
  const db = getDb();
  const project = requireProject(projectId);
  const input = loadReconcileInput(projectId);
  if (!input.obligations.some((o) => o.reviewStatus !== "rejected")) throw new UserError("Add at least one contract obligation before running the reconciliation.");
  const result = reconcile(input);
  const limitations = [...result.limitations];
  const original = input.obligations.filter((o) => o.reviewStatus !== "rejected" && !input.versions.find((v) => v.id === o.versionId)?.isAmendment);
  const originalTotal = original.reduce((sum, o) => sum + (o.amountMinor ?? 0), 0);
  if (originalTotal !== project.contractValueMinor) {
    limitations.unshift(`Original obligations add up to ${formatMoney(originalTotal, project.currency)}, but the project states a contract value of ${formatMoney(project.contractValueMinor, project.currency)}. Some terms may be missing.`);
  }
  const resolveCitation = citationResolver(projectId);

  return db.transaction((tx) => {
    const now = new Date().toISOString();
    const run = tx.insert(analysisRuns).values({
      projectId, kind: "reconciliation", status: "succeeded", inputsVersion: project.inputsVersion, finishedAt: now,
      details: {
        positions: result.positions, summary: result.summary, limitations,
        coverage: { status: project.coverageStatus, start: project.coverageStart, end: project.coverageEnd, note: project.coverageNote },
      },
    }).returning().get();
    const existing = new Map(tx.select().from(findings).where(eq(findings.projectId, projectId)).all().map((f) => [f.key, f]));
    const systemReview = (findingId: string, action: string, from: typeof findings.$inferSelect["reviewStatus"], to: typeof from, note: string) =>
      tx.insert(findingReviews).values({ projectId, findingId, action, fromStatus: from, toStatus: to, note, reviewer: BRAND.name }).run();

    for (const { citations, ...draft } of result.findings) {
      const previous = existing.get(draft.key);
      existing.delete(draft.key);
      let findingId: string;
      if (previous) {
        findingId = previous.id;
        const changed = previous.type !== draft.type || previous.differenceMinor !== draft.differenceMinor;
        const reopen = changed && previous.reviewStatus !== "needs_review";
        tx.update(findings).set({ ...draft, runId: run.id, isCurrent: true, updatedAt: now, ...(reopen ? { reviewStatus: "needs_review" as const } : {}) }).where(eq(findings.id, findingId)).run();
        if (reopen) {
          const amount = (minor: number | null) => (minor === null ? "no amount" : formatMoney(minor, project.currency));
          systemReview(findingId, "reopened", previous.reviewStatus, "needs_review", `Reopened because the result changed from ${amount(previous.differenceMinor)} to ${amount(draft.differenceMinor)}.`);
        }
        tx.delete(findingCitations).where(eq(findingCitations.findingId, findingId)).run();
      } else {
        findingId = tx.insert(findings).values({ ...draft, projectId, runId: run.id }).returning().get().id;
      }
      for (const [ordinal, citation] of citations.entries()) {
        tx.insert(findingCitations).values({ projectId, findingId, ordinal, role: citation.role, ...resolveCitation(citation) }).run();
      }
    }
    // A resolved finding stays resolved once its invoice appears. Anything else no longer detected is retired.
    for (const gone of existing.values()) {
      if (!gone.isCurrent || gone.reviewStatus === "resolved") continue;
      tx.update(findings).set({ isCurrent: false, updatedAt: now }).where(and(eq(findings.projectId, projectId), eq(findings.id, gone.id))).run();
      systemReview(gone.id, "no longer detected", gone.reviewStatus, gone.reviewStatus, "The latest reconciliation does not detect this discrepancy. It no longer counts towards totals.");
    }
    audit(tx, projectId, "Reconciliation run", { subjectId: run.id, detail: `${result.findings.length} findings` });
    return run;
  });
}

function citationResolver(projectId: string) {
  const obligations = new Map(listObligations(projectId).map((o) => [o.id, o]));
  const deliveries = new Map(listDelivery(projectId).map((d) => [d.id, d]));
  const acceptances = new Map(listAcceptance(projectId).map((a) => [a.id, a]));
  const lines = new Map(listInvoices(projectId).flatMap((i) => i.lines.map((l) => [l.id, { ...l, number: i.number }] as const)));
  const sectionLabels = new Map<string, string>();
  const sectionLabel = (documentId: string | null, sectionId: string | null) => {
    if (!documentId || !sectionId) return null;
    if (!sectionLabels.has(sectionId)) for (const s of getSections(projectId, documentId)) sectionLabels.set(s.id, s.label);
    return sectionLabels.get(sectionId) ?? null;
  };
  return ({ sourceType, sourceId }: Citation) => {
    if (sourceType === "invoice_line") {
      const line = lines.get(sourceId)!;
      return { label: `${line.number}: ${line.description}`, documentId: line.documentId, sectionId: null, location: `Row ${line.rowNumber}`, quote: line.rawRow, quoteVerified: true };
    }
    const record = sourceType === "obligation" ? obligations.get(sourceId)! : sourceType === "delivery" ? deliveries.get(sourceId)! : acceptances.get(sourceId)!;
    const label = "ref" in record ? `${record.ref}: ${record.description}` : record.title;
    const location = [sectionLabel(record.documentId, record.sectionId), record.clause && `Clause ${record.clause}`].filter(Boolean).join(", ") || null;
    return { label, documentId: record.documentId, sectionId: record.sectionId, location, quote: record.quote, quoteVerified: record.quoteVerified };
  };
}
