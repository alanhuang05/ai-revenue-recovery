import "server-only";
import { createHash } from "node:crypto";
import { and, eq, gte, sql } from "drizzle-orm";
import { basisChanges, type BasisItem, type FindingBasis } from "@/lib/basis";
import { BRAND } from "@/lib/brand";
import { formatMoney } from "@/lib/money";
import { normalizeText } from "@/lib/quotes";
import { reconcile, type Citation, type FindingDraft, type ReconcileInput } from "@/lib/reconcile";
import { isMonetary } from "@/lib/review";
import { getDb } from "@/server/db/client";
import { analysisRuns, findingCitations, findingReviews, findings } from "@/server/db/schema";
import { UserError } from "@/server/errors";
import { listObligations, listVersions } from "./contracts";
import { getSections } from "./documents";
import { listAcceptance, listDelivery, listLinks } from "./evidence";
import { listImports, listInvoices } from "./invoices";
import { latestReconciliation } from "./projects";
import { audit, requireProject, type Tx } from "./shared";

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
  // Records are read inside the same transaction as the results are written, so a run always describes one version of them.
  return getDb().transaction((tx) => reconcileWithin(tx, projectId), { behavior: "immediate" });
}

function reconcileWithin(tx: Tx, projectId: string) {
  const project = requireProject(projectId, tx);
  const input = loadReconcileInput(projectId);
  if (!input.obligations.some((o) => o.reviewStatus !== "rejected")) throw new UserError("Add at least one contract obligation before running the reconciliation.");
  const result = reconcile(input);
  const limitations = [...result.limitations];
  const original = input.obligations.filter((o) => o.reviewStatus !== "rejected" && !input.versions.find((v) => v.id === o.versionId)?.isAmendment);
  const originalTotal = original.reduce((sum, o) => sum + (o.amountMinor ?? 0), 0);
  if (originalTotal !== project.contractValueMinor) {
    limitations.unshift(`Original obligations add up to ${formatMoney(originalTotal, project.currency)}, but the project states a contract value of ${formatMoney(project.contractValueMinor, project.currency)}. Some terms may be missing.`);
  }
  const records = loadRecords(projectId);
  const resolveCitation = citationResolver(projectId, records);
  const lastRun = latestReconciliation(projectId);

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

  for (const found of result.findings) {
    const { citations, ...rest } = found;
    const draft = { ...rest, basis: findingBasis(found, input, records) };
    const previous = existing.get(draft.key);
    existing.delete(draft.key);
    let findingId: string;
    if (previous) {
      findingId = previous.id;
      const reasons = previous.reviewStatus === "needs_review" ? [] : reasonsToReopen(tx, previous, draft.basis, { currency: project.currency, inputsVersion: project.inputsVersion, lastRunId: lastRun?.id });
      const reopen = reasons.length > 0;
      tx.update(findings).set({ ...draft, runId: run.id, isCurrent: true, updatedAt: now, ...(reopen ? { reviewStatus: "needs_review" as const } : {}) }).where(eq(findings.id, findingId)).run();
      if (reopen) {
        systemReview(findingId, "reopened", previous.reviewStatus, "needs_review", `Reopened automatically. ${reasons.join(" ")}`);
        audit(tx, projectId, "Finding reopened", { subjectId: findingId, actor: BRAND.name });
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
}

function loadRecords(projectId: string) {
  return {
    versions: new Map(listVersions(projectId).map((v) => [v.id, v])),
    obligations: new Map(listObligations(projectId).map((o) => [o.id, o])),
    deliveries: new Map(listDelivery(projectId).map((d) => [d.id, d])),
    acceptances: new Map(listAcceptance(projectId).map((a) => [a.id, a])),
    lines: new Map(listInvoices(projectId).flatMap((i) => i.lines.map((l) => [l.id, { ...l, number: i.number, date: i.invoiceDate }] as const))),
  };
}
type Records = ReturnType<typeof loadRecords>;

const digest = (...parts: (string | number | null)[]) =>
  createHash("sha256").update(JSON.stringify(parts.map((p) => (typeof p === "string" ? normalizeText(p) : p)))).digest("hex");

/**
 * Everything of substance behind a finding. Titles, references, descriptions of obligations, clause numbers, notes and
 * record ids are labels: changing them does not reopen a decision. Uploading the same evidence again does not either.
 */
function findingBasis(draft: FindingDraft, input: ReconcileInput, { versions, obligations, deliveries, acceptances, lines }: Records): FindingBasis {
  const items = draft.citations.map(({ sourceType, sourceId, minor, linkConfirmed }): BasisItem => {
    const link = linkConfirmed ?? false;
    if (sourceType === "obligation") {
      const o = obligations.get(sourceId)!;
      const version = versions.get(o.versionId)!;
      return {
        kind: "terms", checks: { quote: o.quoteVerified, record: o.reviewStatus === "confirmed", link },
        content: digest(o.trigger, o.condition, o.amountMinor, o.currency, o.dueDate, o.quote, version.executionStatus,
          // The effective date only matters when signing is what makes the amount billable.
          o.trigger === "execution" ? version.effectiveDate : null, o.amendment?.changeType ?? null),
      };
    }
    if (sourceType === "invoice_line") {
      const l = lines.get(sourceId)!;
      return { kind: "invoice_line", checks: { quote: true, record: true, link }, content: digest(l.number, l.date, l.description, minor ?? l.amountMinor) };
    }
    if (sourceType === "delivery") {
      const d = deliveries.get(sourceId)!;
      return { kind: "delivery", checks: { quote: d.quoteVerified, record: d.reviewStatus === "confirmed", link }, content: digest(d.status, d.scope, d.date, d.quote) };
    }
    const a = acceptances.get(sourceId)!;
    return { kind: "acceptance", checks: { quote: a.quoteVerified, record: a.reviewStatus === "confirmed", link }, content: digest(a.decision, a.date, a.acceptedBy, a.quote) };
  });
  const { start, end } = input.coverage;
  return {
    type: draft.type, expectedMinor: draft.expectedMinor, invoicedMinor: draft.invoicedMinor, differenceMinor: draft.differenceMinor, eligibility: draft.eligibility, items,
    missing: draft.type === "insufficient_evidence" ? draft.missing : [],
    coverage: isMonetary(draft.type) && start && end ? { start, end } : null,
  };
}

function reasonsToReopen(tx: Tx, previous: typeof findings.$inferSelect, next: FindingBasis, context: { currency: string; inputsVersion: number; lastRunId?: string }): string[] {
  const reasons = previous.basis ? basisChanges(previous.basis, next, context.currency)
    : previous.type !== next.type || previous.differenceMinor !== next.differenceMinor ? ["The result changed."]
      : basisUnknown(tx, previous, context.inputsVersion) ? ["Records have changed since the decision, and its original basis was not recorded."] : [];
  // A resolved or retired finding that disappeared and came back describes a new situation.
  if (previous.runId !== context.lastRunId) reasons.push("It was not detected by the previous reconciliation and has been found again.");
  return reasons;
}

/** For decisions made before bases were stored: true unless every run since the decision used the records as they are now. */
function basisUnknown(tx: Tx, finding: typeof findings.$inferSelect, inputsVersion: number): boolean {
  const decision = tx.select({ at: sql<string | null>`max(${findingReviews.createdAt})` }).from(findingReviews).where(and(eq(findingReviews.projectId, finding.projectId), eq(findingReviews.findingId, finding.id))).get();
  const runs = (since: string) => tx.select({ version: analysisRuns.inputsVersion, at: analysisRuns.createdAt }).from(analysisRuns)
    .where(and(eq(analysisRuns.projectId, finding.projectId), eq(analysisRuns.kind, "reconciliation"), gte(analysisRuns.createdAt, since))).all();
  const all = runs("").sort((a, b) => a.at.localeCompare(b.at));
  const reviewed = decision?.at ? all.filter((r) => r.at <= decision.at!).at(-1) : undefined;
  return !reviewed || all.some((r) => r.at >= reviewed.at && r.version !== inputsVersion);
}

function citationResolver(projectId: string, { obligations, deliveries, acceptances, lines }: Records) {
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
