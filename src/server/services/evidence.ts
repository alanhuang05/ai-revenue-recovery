import "server-only";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { parseMoney } from "@/lib/money";
import { locateQuote } from "@/lib/quotes";
import { suggestReferenceLinks } from "@/lib/reconcile";
import { ACCEPTANCE_DECISIONS, DELIVERY_STATUSES, SCOPE_ASSESSMENTS, type LinkStatus, type RecordReview } from "@/lib/types";
import { getDb } from "@/server/db/client";
import { acceptanceEvidence, deliveryEvidence, evidenceLinks, invoiceLineItems, invoices } from "@/server/db/schema";
import { NotFoundError, UserError } from "@/server/errors";
import { listObligations, optionalDate, requireObligation } from "./contracts";
import { getDocument, getSections } from "./documents";
import { audit, inputsChanged, requireProject } from "./shared";

export type EvidenceKind = "delivery" | "acceptance";
const tableFor = (kind: EvidenceKind) => (kind === "delivery" ? deliveryEvidence : acceptanceEvidence);

export function listDelivery(projectId: string) {
  return getDb().select().from(deliveryEvidence).where(eq(deliveryEvidence.projectId, projectId)).orderBy(asc(deliveryEvidence.date), asc(deliveryEvidence.title)).all();
}
export function listAcceptance(projectId: string) {
  return getDb().select().from(acceptanceEvidence).where(eq(acceptanceEvidence.projectId, projectId)).orderBy(asc(acceptanceEvidence.date), asc(acceptanceEvidence.title)).all();
}
export function listLinks(projectId: string) {
  return getDb().select().from(evidenceLinks).where(eq(evidenceLinks.projectId, projectId)).orderBy(asc(evidenceLinks.createdAt)).all();
}

const common = { title: z.string().trim().min(1, "Enter a description").max(300), date: optionalDate, documentId: z.string().min(1, "Choose the source document"), quote: z.string().trim().max(4000) };
export const evidenceInput = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("delivery"), ...common, status: z.enum(DELIVERY_STATUSES), scope: z.enum(SCOPE_ASSESSMENTS) }),
  z.object({ kind: z.literal("acceptance"), ...common, decision: z.enum(ACCEPTANCE_DECISIONS), acceptedBy: z.string().trim().max(160) }),
]);
export type EvidenceInput = z.input<typeof evidenceInput>;

function requireEvidence(projectId: string, kind: EvidenceKind, id: string) {
  const table = tableFor(kind);
  const row = getDb().select().from(table).where(and(eq(table.projectId, projectId), eq(table.id, id))).get();
  if (!row) throw new NotFoundError("The evidence record");
  return row;
}

/** Evidence entered by hand must still quote its source, so every finding can be traced. */
export function saveEvidence(projectId: string, raw: EvidenceInput, evidenceId?: string): string {
  const input = evidenceInput.parse(raw);
  requireProject(projectId);
  getDocument(projectId, input.documentId);
  if (evidenceId) requireEvidence(projectId, input.kind, evidenceId);
  const located = locateQuote(input.quote, getSections(projectId, input.documentId));
  if (!located) throw new UserError("That quotation was not found in the selected document. Copy at least a full phrase exactly as it appears.");
  const shared = {
    title: input.title, date: input.date || null, documentId: input.documentId, quote: input.quote,
    quoteVerified: true, sectionId: located.sectionId, reviewStatus: "confirmed" as const,
  };
  return getDb().transaction((tx) => {
    let id = evidenceId;
    if (input.kind === "delivery") {
      const values = { ...shared, status: input.status, scope: input.scope };
      if (id) tx.update(deliveryEvidence).set(values).where(eq(deliveryEvidence.id, id)).run();
      else id = tx.insert(deliveryEvidence).values({ ...values, projectId, source: "manual" }).returning().get().id;
    } else {
      const values = { ...shared, decision: input.decision, acceptedBy: input.acceptedBy || null };
      if (id) tx.update(acceptanceEvidence).set(values).where(eq(acceptanceEvidence.id, id)).run();
      else id = tx.insert(acceptanceEvidence).values({ ...values, projectId, source: "manual" }).returning().get().id;
    }
    inputsChanged(tx, projectId);
    audit(tx, projectId, evidenceId ? "Evidence corrected and confirmed" : "Evidence entered manually", { subjectId: id, detail: input.kind });
    return id;
  });
}

export function reviewEvidence(projectId: string, kind: EvidenceKind, id: string, status: RecordReview, actor?: string): void {
  requireEvidence(projectId, kind, id);
  getDb().transaction((tx) => {
    tx.update(tableFor(kind)).set({ reviewStatus: status }).where(eq(tableFor(kind).id, id)).run();
    inputsChanged(tx, projectId);
    audit(tx, projectId, `Evidence ${status.replace("_", " ")}`, { subjectId: id, detail: kind, actor });
  });
}

/** A link made by a person is confirmed and overrides any earlier suggestion or rejection. */
export function linkEvidence(projectId: string, obligationId: string, kind: EvidenceKind, evidenceId: string): void {
  requireObligation(projectId, obligationId);
  requireEvidence(projectId, kind, evidenceId);
  const column = kind === "delivery" ? evidenceLinks.deliveryId : evidenceLinks.acceptanceId;
  getDb().transaction((tx) => {
    tx.delete(evidenceLinks).where(and(eq(evidenceLinks.projectId, projectId), eq(evidenceLinks.obligationId, obligationId), eq(column, evidenceId))).run();
    tx.insert(evidenceLinks).values({
      projectId, obligationId, deliveryId: kind === "delivery" ? evidenceId : null, acceptanceId: kind === "acceptance" ? evidenceId : null,
      status: "confirmed", source: "manual", rationale: "Linked by the operator.",
    }).run();
    inputsChanged(tx, projectId);
    audit(tx, projectId, "Evidence linked", { subjectId: obligationId, detail: kind });
  });
}

export function setLinkStatus(projectId: string, linkId: string, status: LinkStatus, actor?: string): void {
  const db = getDb();
  const link = db.select().from(evidenceLinks).where(and(eq(evidenceLinks.projectId, projectId), eq(evidenceLinks.id, linkId))).get();
  if (!link) throw new NotFoundError("The link");
  db.transaction((tx) => {
    tx.update(evidenceLinks).set({ status }).where(eq(evidenceLinks.id, linkId)).run();
    inputsChanged(tx, projectId);
    audit(tx, projectId, `Link ${status}`, { subjectId: linkId, actor });
  });
}

/**
 * Sets every obligation an invoice line bills. Replaces earlier links for the line.
 * Several obligations need explicit amounts that do not exceed the line.
 */
export function matchLine(projectId: string, lineId: string, matches: { obligationId: string; amount: string }[], unrelated = false): void {
  const db = getDb();
  const line = db.select({ line: invoiceLineItems, currency: invoices.currency }).from(invoiceLineItems).innerJoin(invoices, eq(invoices.id, invoiceLineItems.invoiceId))
    .where(and(eq(invoiceLineItems.projectId, projectId), eq(invoiceLineItems.id, lineId))).get();
  if (!line) throw new NotFoundError("The invoice line");
  const chosen = matches.filter((m) => m.obligationId);
  if (new Set(chosen.map((m) => m.obligationId)).size !== chosen.length) throw new UserError("Choose each obligation once.");
  const parsed = chosen.map((match) => {
    requireObligation(projectId, match.obligationId);
    if (!match.amount.trim()) {
      if (chosen.length > 1) throw new UserError("Enter the amount for each obligation when a line covers more than one.");
      return { ...match, minor: null };
    }
    const amount = parseMoney(match.amount, line.currency);
    if (!amount.ok) throw new UserError(amount.error);
    if (Math.sign(amount.minor) !== Math.sign(line.line.amountMinor)) throw new UserError("The split must have the same sign as the invoice line.");
    return { ...match, minor: amount.minor };
  });
  const total = parsed.reduce((sum, m) => sum + (m.minor ?? 0), 0);
  if (Math.abs(total) > Math.abs(line.line.amountMinor)) throw new UserError("The split adds up to more than the invoice line.");
  db.transaction((tx) => {
    tx.delete(evidenceLinks).where(and(eq(evidenceLinks.projectId, projectId), eq(evidenceLinks.invoiceLineId, lineId))).run();
    for (const match of parsed) {
      tx.insert(evidenceLinks).values({
        projectId, obligationId: match.obligationId, invoiceLineId: lineId, allocatedMinor: match.minor,
        status: "confirmed", source: "manual", rationale: "Matched by the operator.",
      }).run();
    }
    tx.update(invoiceLineItems).set({ unrelated: unrelated && !parsed.length }).where(eq(invoiceLineItems.id, lineId)).run();
    inputsChanged(tx, projectId);
    audit(tx, projectId, parsed.length ? "Invoice line matched" : unrelated ? "Invoice line marked unrelated" : "Invoice line unmatched", { subjectId: lineId });
  });
}

/** Suggests links for unmatched lines that name exactly one obligation. Needs no model. */
export function suggestLineMatches(projectId: string): number {
  const db = getDb();
  requireProject(projectId);
  const linked = new Set(listLinks(projectId).flatMap((l) => (l.invoiceLineId ? [l.invoiceLineId] : [])));
  const lines = db.select().from(invoiceLineItems).where(and(eq(invoiceLineItems.projectId, projectId), eq(invoiceLineItems.unrelated, false))).all().filter((l) => !linked.has(l.id));
  const suggestions = suggestReferenceLinks(lines, listObligations(projectId).filter((o) => o.reviewStatus !== "rejected"));
  if (!suggestions.length) return 0;
  db.transaction((tx) => {
    for (const s of suggestions) {
      tx.insert(evidenceLinks).values({
        projectId, obligationId: s.obligationId, invoiceLineId: s.lineId, status: "suggested", source: "rule",
        rationale: "The line description names this obligation.",
      }).onConflictDoNothing().run();
    }
    inputsChanged(tx, projectId);
    audit(tx, projectId, "Invoice matches suggested by reference", { detail: String(suggestions.length) });
  });
  return suggestions.length;
}

export function confirmSuggestedLinks(projectId: string, linkIds: string[], actor?: string): void {
  if (!linkIds.length) return;
  getDb().transaction((tx) => {
    const result = tx.update(evidenceLinks).set({ status: sql`'confirmed'` })
      .where(and(eq(evidenceLinks.projectId, projectId), eq(evidenceLinks.status, "suggested"), inArray(evidenceLinks.id, linkIds))).run();
    inputsChanged(tx, projectId);
    audit(tx, projectId, "Suggested links confirmed", { detail: String(result.changes), actor });
  });
}
