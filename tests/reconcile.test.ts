import { describe, expect, it } from "vitest";
import { reconcile, suggestReferenceLinks, type RAcceptance, type RDelivery, type RLine, type RLink, type RObligation, type ReconcileInput } from "@/lib/reconcile";

const K = 1000_00;
const original = { id: "v0", label: "SOW", isAmendment: false, executionStatus: "executed" as const, effectiveDate: "2026-01-01" };
const change = { id: "v1", label: "CO-1", isAmendment: true, executionStatus: "executed" as const, effectiveDate: "2026-02-01" };
const change2 = { ...change, id: "v2", label: "CO-2" };
const ob = (id: string, amountMinor: number | null = 10 * K, extra: Partial<RObligation> = {}): RObligation =>
  ({ id, ref: id, description: `Work ${id}`, versionId: "v0", trigger: "acceptance", amountMinor, currency: "USD", dueDate: null, reviewStatus: "confirmed", ...extra });
const acc = (id: string, extra: Partial<RAcceptance> = {}): RAcceptance => ({ id, title: id, date: "2026-03-01", decision: "accepted", usable: true, confirmed: true, ...extra });
const del = (id: string, extra: Partial<RDelivery> = {}): RDelivery => ({ id, title: id, date: "2026-02-20", status: "completed", scope: "in_scope", usable: true, confirmed: true, ...extra });
const line = (id: string, amountMinor: number, extra: Partial<RLine> = {}): RLine =>
  ({ id, invoiceNumber: `INV-${id}`, invoiceDate: "2026-03-05", description: "Services", amountMinor, currency: "USD", invoiceStatus: "issued", excluded: false, unrelated: false, ...extra });
const link = (obligationId: string, kind: RLink["kind"], targetId: string, extra: Partial<RLink> = {}): RLink => ({ obligationId, kind, targetId, status: "confirmed", allocatedMinor: null, ...extra });
/** One accepted obligation "M1" with complete invoice coverage. */
const base = (extra: Partial<ReconcileInput> = {}): ReconcileInput => ({
  currency: "USD", periodStart: "2026-01-01", periodEnd: "2026-06-30",
  coverage: { status: "complete", start: "2026-01-01", end: "2026-06-30", importCount: 1, unresolvedImports: 0 },
  versions: [original, change, change2], obligations: [ob("M1")], amendments: [], deliveries: [], acceptances: [acc("a1")], lines: [], links: [link("M1", "acceptance", "a1")], ...extra,
});
const only = (input: ReconcileInput) => {
  const { findings } = reconcile(input);
  expect(findings).toHaveLength(1);
  return findings[0]!;
};

describe("missing milestone invoice", () => {
  it("reports the full amount when accepted work has no invoice", () => {
    expect(only(base())).toMatchObject({ type: "missing_milestone_invoice", expectedMinor: 10 * K, invoicedMinor: 0, differenceMinor: 10 * K, evidenceStatus: "confirmed" });
  });
  it("reports nothing when the milestone is invoiced", () => {
    expect(reconcile(base({ lines: [line("1", 10 * K)], links: [link("M1", "acceptance", "a1"), link("M1", "invoice_line", "1")] })).findings).toEqual([]);
  });
  it("marks evidence as unconfirmed when the link is only suggested", () => {
    expect(only(base({ links: [link("M1", "acceptance", "a1", { status: "suggested" })] })).evidenceStatus).toBe("unconfirmed");
  });
  it.each(["draft", "void"] as const)("does not treat a %s invoice as billed", (invoiceStatus) => {
    const finding = only(base({ lines: [line("1", 10 * K, { invoiceStatus })], links: [link("M1", "acceptance", "a1"), link("M1", "invoice_line", "1")] }));
    expect(finding).toMatchObject({ type: "missing_milestone_invoice", differenceMinor: 10 * K });
  });
});

describe("partial invoices, credits and duplicates", () => {
  const withLines = (...lines: RLine[]) => base({ lines, links: [link("M1", "acceptance", "a1"), ...lines.map((l) => link("M1", "invoice_line", l.id))] });
  it("adds instalments and reports the shortfall", () => {
    expect(only(withLines(line("1", 4 * K), line("2", 5 * K)))).toMatchObject({ type: "underbilled", invoicedMinor: 9 * K, differenceMinor: 1 * K });
  });
  it("subtracts credit notes", () => {
    expect(only(withLines(line("1", 10 * K), line("2", -3 * K)))).toMatchObject({ type: "underbilled", differenceMinor: 3 * K });
  });
  it("never claims more than the contractual amount", () => {
    expect(only(withLines(line("1", -2 * K)))).toMatchObject({ differenceMinor: 10 * K });
  });
  it("ignores lines excluded as repeats", () => {
    expect(only(withLines(line("1", 5 * K), line("2", 5 * K, { excluded: true }))).differenceMinor).toBe(5 * K);
  });
  it("does not claim missed billing while part of an invoice line is unexplained", () => {
    const finding = only(base({
      obligations: [ob("M1"), ob("M2", 13 * K)], lines: [line("1", 23 * K)], acceptances: [acc("a1"), acc("a2")],
      links: [link("M1", "acceptance", "a1"), link("M2", "acceptance", "a2"), link("M2", "invoice_line", "1", { allocatedMinor: 13 * K })],
    }));
    expect(finding).toMatchObject({ type: "insufficient_evidence", obligationId: "M1", differenceMinor: 10 * K });
    expect(JSON.stringify(finding.missing.concat(finding.summary, finding.logic))).toContain("is not allocated and may cover this obligation");
  });
  it("does not call a fee billable on signature eligible until execution is confirmed", () => {
    const finding = only(base({ obligations: [ob("M1", 10 * K, { trigger: "execution" })], versions: [{ ...original, executionStatus: "unknown" }], links: [] }));
    expect(finding).toMatchObject({ type: "insufficient_evidence", eligibility: "not_established" });
    expect(finding.logic.join()).not.toContain("is confirmed as executed");
    expect(finding.missing.filter((m) => m.includes("was executed"))).toHaveLength(1);
  });
  it("warns when an executed amendment has no recorded terms", () => {
    const quiet = reconcile(base({ versions: [original] }));
    const silent = reconcile(base({ versions: [original, change] }));
    expect(silent.findings[0]?.type).toBe("missing_milestone_invoice");
    expect(silent.findings[0]?.alternatives.join()).toContain("CO-1 is marked as executed but has no recorded terms");
    expect(silent.limitations.join()).toContain("1 executed amendment has no recorded terms");
    expect(quiet.limitations.join()).not.toContain("no recorded terms");
  });
  it("reports overbilling as a position, not a finding", () => {
    const result = reconcile(withLines(line("1", 11 * K)));
    expect(result.findings).toEqual([]);
    expect(result.positions[0]?.state).toBe("overbilled");
    expect(result.summary.overbilledMinor).toBe(1 * K);
  });
  it("splits one line across obligations by explicit amounts", () => {
    const input = base({
      obligations: [ob("M1"), ob("M2", 5 * K)], lines: [line("1", 14 * K)],
      links: [link("M1", "acceptance", "a1"), link("M2", "acceptance", "a1"), link("M1", "invoice_line", "1", { allocatedMinor: 10 * K }), link("M2", "invoice_line", "1", { allocatedMinor: 4 * K })],
    });
    expect(only(input)).toMatchObject({ obligationId: "M2", type: "underbilled", differenceMinor: 1 * K });
  });
  it("does not count a shared line twice when the split is missing", () => {
    const input = base({
      obligations: [ob("M1"), ob("M2")], lines: [line("1", 10 * K)],
      links: [link("M1", "acceptance", "a1"), link("M2", "acceptance", "a1"), link("M1", "invoice_line", "1"), link("M2", "invoice_line", "1")],
    });
    const { findings, summary } = reconcile(input);
    expect(findings.map((f) => f.type)).toEqual(["insufficient_evidence", "insufficient_evidence"]);
    expect(summary.allocatedMinor).toBe(0);
  });
});

describe("amendments", () => {
  const amended = (changeType: "adds" | "replaces" | "modifies" | "unclear", amount: number, extra: Partial<ReconcileInput> = {}) => base({
    obligations: [ob("M1"), ob("X", amount, { versionId: "v1" })],
    amendments: [{ obligationId: "X", changeType, targetObligationId: changeType === "adds" || changeType === "unclear" ? null : "M1" }], ...extra,
  });
  it("reports an executed, accepted and unbilled addition", () => {
    const { findings, summary } = reconcile(amended("adds", 6 * K, {
      lines: [line("1", 10 * K)], links: [link("M1", "acceptance", "a1"), link("M1", "invoice_line", "1"), link("X", "acceptance", "a1")],
    }));
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({ type: "unbilled_amendment", obligationId: "X", differenceMinor: 6 * K });
    expect(summary.contractedMinor).toBe(16 * K);
  });
  it("supersedes the earlier obligation and carries its evidence and invoices across", () => {
    const { findings, summary } = reconcile(amended("replaces", 12 * K, { lines: [line("1", 10 * K)], links: [link("M1", "acceptance", "a1"), link("M1", "invoice_line", "1")] }));
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({ type: "underbilled", obligationId: "X", expectedMinor: 12 * K, differenceMinor: 2 * K });
    expect(summary.contractedMinor).toBe(12 * K);
  });
  it.each([[3 * K, 13 * K], [-3 * K, 7 * K]])("applies a change of %i to the original obligation", (delta, expected) => {
    expect(only(amended("modifies", delta))).toMatchObject({ obligationId: "M1", expectedMinor: expected, differenceMinor: expected });
  });
  it("gives an unexecuted amendment no financial effect", () => {
    const { findings, summary } = reconcile(amended("adds", 6 * K, { versions: [original, { ...change, executionStatus: "unknown" }], links: [link("M1", "acceptance", "a1"), link("X", "acceptance", "a1")] }));
    expect(summary.contractedMinor).toBe(10 * K);
    expect(findings.find((f) => f.obligationId === "X")).toMatchObject({ type: "insufficient_evidence", differenceMinor: 6 * K });
    expect(findings.find((f) => f.obligationId === "M1")?.type).toBe("missing_milestone_invoice");
  });
  it("holds the target when a pending amendment may change it", () => {
    const { findings } = reconcile(amended("replaces", 8 * K, { versions: [original, { ...change, executionStatus: "unknown" }] }));
    expect(findings.map((f) => f.type)).toEqual(["insufficient_evidence", "insufficient_evidence"]);
  });
  it.each(["unclear", "replaces"] as const)("asks for review when a %s amendment has no target", (changeType) => {
    const input = amended(changeType, 6 * K);
    input.amendments[0]!.targetObligationId = null;
    expect(reconcile(input).findings.find((f) => f.obligationId === "X")?.type).toBe("insufficient_evidence");
  });
  it("does not choose between two replacements of the same obligation", () => {
    const { findings, summary } = reconcile(base({
      obligations: [ob("M1"), ob("X", 12 * K, { versionId: "v1" }), ob("Y", 14 * K, { versionId: "v2" })],
      amendments: [{ obligationId: "X", changeType: "replaces", targetObligationId: "M1" }, { obligationId: "Y", changeType: "replaces", targetObligationId: "M1" }],
    }));
    expect(findings.every((f) => f.type === "insufficient_evidence")).toBe(true);
    expect(summary.contractedMinor).toBe(10 * K);
  });
  it("survives amendments that refer to each other", () => {
    const { findings } = reconcile(base({
      obligations: [ob("X", K, { versionId: "v1" }), ob("Y", K, { versionId: "v2" })], links: [],
      amendments: [{ obligationId: "X", changeType: "replaces", targetObligationId: "Y" }, { obligationId: "Y", changeType: "replaces", targetObligationId: "X" }],
    }));
    expect(findings.map((f) => f.type)).toEqual(["insufficient_evidence", "insufficient_evidence"]);
  });
});

describe("billing conditions", () => {
  it("reports nothing for a future milestone", () => {
    const result = reconcile(base({ obligations: [ob("M1", 5 * K, { dueDate: "2026-12-15" })], links: [] }));
    expect(result.findings).toEqual([]);
    expect(result.summary.notYetInvoiceableMinor).toBe(5 * K);
  });
  it("reports nothing when acceptance falls after the period", () => {
    expect(reconcile(base({ acceptances: [acc("a1", { date: "2026-07-01" })] })).findings).toEqual([]);
  });
  it("does not claim missed revenue when acceptance is missing", () => {
    expect(only(base({ deliveries: [del("d1")], links: [link("M1", "delivery", "d1")] }))).toMatchObject({ type: "insufficient_evidence", eligibility: "not_established" });
  });
  it.each([
    ["ambiguous", acc("a1", { decision: "ambiguous" })], ["conditional", acc("a1", { decision: "conditional" })],
    ["undated", acc("a1", { date: null })], ["unverified", acc("a1", { usable: false })],
  ])("treats %s acceptance as insufficient", (_, acceptance) => {
    expect(only(base({ acceptances: [acceptance] })).type).toBe("insufficient_evidence");
  });
  it("treats a rejection after acceptance as unresolved", () => {
    const input = base({ acceptances: [acc("a1"), acc("a2", { decision: "rejected", date: "2026-03-10" })], links: [link("M1", "acceptance", "a1"), link("M1", "acceptance", "a2")] });
    expect(only(input).type).toBe("insufficient_evidence");
  });
  it("ignores evidence whose link was rejected", () => {
    expect(reconcile(base({ links: [link("M1", "acceptance", "a1", { status: "rejected" })] })).findings).toEqual([]);
  });
  it.each([
    ["unconfirmed terms", { obligations: [ob("M1", 10 * K, { reviewStatus: "needs_review" })] }],
    ["an unknown amount", { obligations: [ob("M1", null)] }],
    ["another currency", { obligations: [ob("M1", 10 * K, { currency: "EUR" })] }],
    ["an unknown trigger", { obligations: [ob("M1", 10 * K, { trigger: "unknown" })] }],
    ["an unconfirmed agreement", { versions: [{ ...original, executionStatus: "unknown" as const }] }],
  ])("needs review with %s", (_, extra) => expect(only(base(extra)).type).toBe("insufficient_evidence"));
  it("supports date and delivery triggers", () => {
    expect(only(base({ obligations: [ob("M1", K, { trigger: "date", dueDate: "2026-04-01" })], links: [] })).type).toBe("missing_milestone_invoice");
    expect(only(base({ obligations: [ob("M1", K, { trigger: "delivery" })], deliveries: [del("d1")], links: [link("M1", "delivery", "d1")] })).type).toBe("missing_milestone_invoice");
  });
});

describe("invoice coverage", () => {
  it.each([
    ["partial", { status: "partial" as const }], ["not stated", { status: "unknown" as const }], ["never imported", { importCount: 0 }],
    ["left with failed rows", { unresolvedImports: 1 }], ["ending too early", { end: "2026-02-15" }], ["starting too late", { start: "2026-04-01" }],
  ])("does not claim missed revenue when the export is %s", (_, coverage) => {
    const input = base();
    input.coverage = { ...input.coverage, ...coverage };
    const result = reconcile(input);
    expect(result.findings.map((f) => f.type)).toEqual(["insufficient_evidence"]);
    expect(result.summary.discrepancyMinor).toBe(0);
  });
  it("asks for review when an unmatched line could be the missing invoice", () => {
    expect(only(base({ lines: [line("1", 10 * K)] })).type).toBe("insufficient_evidence");
    expect(only(base({ lines: [line("1", 9 * K, { description: "Fee for M1" })] })).type).toBe("insufficient_evidence");
    expect(only(base({ lines: [line("1", 10 * K, { unrelated: true })] })).type).toBe("missing_milestone_invoice");
  });
});

describe("scope exposure and totals", () => {
  it("keeps unapproved scope without an amount", () => {
    const result = reconcile(base({ obligations: [ob("M1", K, { dueDate: "2026-12-01" })], links: [], deliveries: [del("d1", { scope: "possibly_out_of_scope" })] }));
    expect(result.findings).toHaveLength(1);
    expect(result.findings[0]).toMatchObject({ type: "scope_exposure", differenceMinor: null, expectedMinor: null });
    expect(result.summary.discrepancyMinor).toBe(0);
  });
  it("treats work under a declined amendment as scope exposure", () => {
    const { findings } = reconcile(base({
      versions: [original, { ...change, executionStatus: "not_executed" }], obligations: [ob("X", 6 * K, { versionId: "v1" })],
      amendments: [{ obligationId: "X", changeType: "adds", targetObligationId: null }], deliveries: [del("d1")], links: [link("X", "delivery", "d1")],
    }));
    expect(findings.map((f) => f.type)).toEqual(["scope_exposure"]);
  });
  it("produces one finding per discrepancy and a balanced statement", () => {
    const { findings, summary } = reconcile(base({
      obligations: [ob("M1"), ob("M2", 20 * K), ob("M3", 5 * K), ob("M4", 7 * K, { reviewStatus: "needs_review" }), ob("X", 2 * K, { versionId: "v1" })],
      amendments: [{ obligationId: "X", changeType: "modifies", targetObligationId: "M2" }],
      lines: [line("1", 15 * K), line("2", 6 * K)],
      links: [...["M1", "M2", "M4"].map((m) => link(m, "acceptance", "a1")), link("M2", "invoice_line", "1"), link("X", "invoice_line", "2")],
    }));
    expect(new Set(findings.map((f) => f.key)).size).toBe(findings.length);
    expect(summary.contractedMinor).toBe(summary.allocatedMinor + summary.discrepancyMinor + summary.needsEvidenceMinor + summary.notYetInvoiceableMinor - summary.overbilledMinor);
    expect(summary).toMatchObject({ contractedMinor: 44 * K, allocatedMinor: 21 * K, discrepancyMinor: 11 * K, needsEvidenceMinor: 7 * K, notYetInvoiceableMinor: 5 * K });
  });
  it("suggests a match only for an unambiguous reference", () => {
    const obligations = [{ id: "1", ref: "M1" }, { id: "2", ref: "M10" }, { id: "3", ref: "CO-1" }];
    const lines = [{ id: "a", description: "Milestone M10 build" }, { id: "b", description: "M1 including CO-1" }, { id: "c", description: "Consulting" }];
    expect(suggestReferenceLinks(lines, obligations)).toEqual([{ lineId: "a", obligationId: "2" }]);
  });
});
