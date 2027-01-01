/** What still has to happen before an assessment can be relied on. Derived from counts, so it never touches document text. */
export type ReadinessInput = {
  documents: { total: number; unreadable: number; contracts: number; delivery: number; acceptance: number; invoiceExports: number; exportsNotImported: number };
  obligations: { total: number; toReview: number; versionsUnconfirmed: number; amendmentsWithoutTerms: number };
  evidence: { total: number; toReview: number; linksToReview: number };
  invoices: { imports: number; unresolvedImports: number; invoices: number; unmatchedLines: number; coverage: "unknown" | "partial" | "complete" };
  findings: { reconciled: boolean; stale: boolean; needsReview: number; reviewed: number };
};
export type Check = { label: string; done: boolean; path: string; /** The button for doing it next. */ action: string; required?: boolean };

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** In working order. Only recording an obligation is strictly required. Anything else left open becomes an evidence gap. */
export function checksBeforeReconciling({ documents: d, obligations: o, evidence: e, invoices: i }: ReadinessInput): Check[] {
  return [
    { label: d.unreadable ? `${plural(d.unreadable, "document", "documents")} could not be read` : d.contracts ? "Contract uploaded" : "No contract uploaded", done: d.contracts > 0 && !d.unreadable, path: "/documents", action: d.unreadable ? "Replace the unreadable file" : "Upload the contract" },
    { label: o.total ? "Obligations recorded" : "No obligations recorded", done: o.total > 0, path: d.contracts ? "/documents" : "/obligations", action: "Extract or enter obligations", required: true },
    // Checks that have nothing to check yet are left out.
    ...(o.total ? [{ label: o.toReview ? `${plural(o.toReview, "obligation has", "obligations have")} terms to confirm` : "Obligation terms confirmed", done: !o.toReview, path: "/obligations", action: "Review obligations" }] : []),
    ...(o.amendmentsWithoutTerms ? [{ label: `${plural(o.amendmentsWithoutTerms, "executed amendment has", "executed amendments have")} no recorded terms`, done: false, path: "/obligations", action: "Record the amendment terms" }] : []),
    ...(d.contracts ? [{ label: o.versionsUnconfirmed ? `${plural(o.versionsUnconfirmed, "contract document", "contract documents")} without confirmed execution` : "Contract execution confirmed", done: !o.versionsUnconfirmed, path: "/obligations", action: "Confirm which documents were signed" }] : []),
    { label: !e.total ? "No delivery or acceptance evidence" : e.toReview || e.linksToReview ? `${plural(e.toReview + e.linksToReview, "evidence record or link", "evidence records or links")} to review` : "Evidence reviewed", done: e.total > 0 && !e.toReview && !e.linksToReview, path: e.total ? "/evidence" : "/documents", action: e.total ? "Review evidence" : "Add delivery and acceptance records" },
    { label: !i.imports ? "No invoices imported" : i.unresolvedImports ? `${plural(i.unresolvedImports, "import has", "imports have")} failed rows` : d.exportsNotImported ? "An invoice export is waiting to be imported" : "Invoices imported", done: i.imports > 0 && !i.unresolvedImports && !d.exportsNotImported, path: i.imports || d.exportsNotImported ? "/invoices" : "/documents", action: d.exportsNotImported ? "Import the invoice export" : i.imports ? "Deal with failed rows" : "Upload an invoice export" },
    ...(i.imports ? [{ label: i.unmatchedLines ? `${plural(i.unmatchedLines, "invoice line", "invoice lines")} to match` : "Invoice lines matched", done: !i.unmatchedLines, path: "/invoices", action: "Match invoice lines" }] : []),
    { label: i.coverage === "complete" ? "Invoice coverage confirmed" : i.coverage === "partial" ? "Invoice export is known to be incomplete" : "Invoice coverage not confirmed", done: i.coverage === "complete", path: "/invoices", action: "Confirm invoice coverage" },
  ];
}
