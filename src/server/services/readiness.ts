import "server-only";
import { sumMinor } from "@/lib/money";
import { totalFindings } from "@/lib/review";
import type { ReadinessInput } from "@/lib/readiness";
import { listObligations, listVersions } from "./contracts";
import { listDocuments } from "./documents";
import { listAcceptance, listDelivery, listLinks } from "./evidence";
import { listFindings } from "./findings";
import { listImports, listInvoices } from "./invoices";
import { reconciliationState, getProject } from "./projects";

/** Counts what has been recorded and reviewed in one project. */
export function readiness(projectId: string): ReadinessInput {
  const project = getProject(projectId);
  const documents = listDocuments(projectId);
  const of = (...categories: string[]) => documents.filter((d) => categories.includes(d.category)).length;
  const obligations = listObligations(projectId).filter((o) => o.reviewStatus !== "rejected");
  const evidence = [...listDelivery(projectId), ...listAcceptance(projectId)].filter((e) => e.reviewStatus !== "rejected");
  const live = new Set([...obligations, ...evidence].map((r) => r.id));
  const links = listLinks(projectId).filter((l) => l.status !== "rejected" && live.has(l.obligationId));
  const imports = listImports(projectId);
  const imported = new Set(imports.map((i) => i.documentId));
  const invoices = listInvoices(projectId);
  const confirmedFor = Map.groupBy(links.filter((l) => l.status === "confirmed" && l.invoiceLineId), (l) => l.invoiceLineId!);
  // A split that leaves part of the line over is still open.
  const settled = (line: { id: string; amountMinor: number }) => {
    const shares = confirmedFor.get(line.id);
    return !!shares && (shares.some((l) => l.allocatedMinor === null) || sumMinor(shares.map((l) => l.allocatedMinor!)) === line.amountMinor);
  };
  const versions = listVersions(projectId);
  const lines = invoices.filter((i) => i.status !== "draft" && i.status !== "void").flatMap((i) => i.lines).filter((l) => !l.excluded && !l.unrelated);
  const { run, stale } = reconciliationState(projectId, project);
  const totals = totalFindings(listFindings(projectId));
  return {
    documents: {
      total: documents.length, unreadable: documents.filter((d) => d.parseStatus === "failed").length, contracts: of("contract", "amendment"),
      delivery: of("delivery"), acceptance: of("acceptance"), invoiceExports: of("invoice_export"),
      exportsNotImported: documents.filter((d) => d.category === "invoice_export" && d.parseStatus === "parsed" && !imported.has(d.id)).length,
    },
    obligations: { total: obligations.length, toReview: obligations.filter((o) => o.reviewStatus === "needs_review").length, versionsUnconfirmed: versions.filter((v) => v.executionStatus === "unknown").length,
      amendmentsWithoutTerms: versions.filter((v) => v.kind === "amendment" && v.executionStatus === "executed" && !obligations.some((o) => o.versionId === v.id)).length },
    evidence: {
      total: evidence.length, toReview: evidence.filter((e) => e.reviewStatus === "needs_review").length,
      linksToReview: links.filter((l) => l.status === "suggested" && live.has((l.deliveryId ?? l.acceptanceId)!)).length,
    },
    invoices: {
      imports: imports.length, unresolvedImports: imports.filter((i) => i.status !== "complete" && !i.acknowledgedNote).length, invoices: invoices.length,
      unmatchedLines: lines.filter((l) => !settled(l)).length, coverage: project.coverageStatus,
    },
    findings: { reconciled: !!run, stale, needsReview: totals.needsReview, reviewed: totals.reviewed },
  };
}
