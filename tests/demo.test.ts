import { beforeAll, describe, expect, it } from "vitest";
import { loadDemoProject } from "@/demo/load";
import { totalFindings } from "@/lib/review";
import { listAcceptance, listDelivery } from "@/server/services/evidence";
import { listObligations, listVersions } from "@/server/services/contracts";
import { getFinding, listFindings, reviewFinding } from "@/server/services/findings";
import { listImports, listInvoices } from "@/server/services/invoices";
import { runReconciliation } from "@/server/services/reconciliation";

let projectId: string;
beforeAll(async () => {
  projectId = await loadDemoProject();
});

describe("Acme demo project", () => {
  it("verifies every extracted quotation against the parsed files", () => {
    const records = [...listObligations(projectId), ...listDelivery(projectId), ...listAcceptance(projectId)];
    expect(records).toHaveLength(28);
    expect(records.filter((r) => !r.quoteVerified)).toEqual([]);
  });

  it("skips the repeated invoice in the second export", () => {
    const [first, second] = listImports(projectId);
    expect(first).toMatchObject({ status: "complete", importedRows: 6, duplicateRows: 0 });
    expect(second).toMatchObject({ status: "complete", importedRows: 1, duplicateRows: 1 });
    expect(listInvoices(projectId).filter((i) => i.number === "INV-2066")).toHaveLength(1);
  });

  it("leaves the ambiguous change order for a person", () => {
    expect(listVersions(projectId).find((v) => v.label.includes("CO-4"))?.executionStatus).toBe("unknown");
    expect(listObligations(projectId).find((o) => o.ref === "CO-4")?.reviewStatus).toBe("needs_review");
  });

  it("reconciles to the documented totals", () => {
    const { details } = runReconciliation(projectId);
    expect(details.summary).toEqual({
      contractedMinor: 118_000_00, invoicedMinor: 90_000_00, allocatedMinor: 90_000_00, unallocatedMinor: 0,
      discrepancyMinor: 23_000_00, needsEvidenceMinor: 0, notYetInvoiceableMinor: 5_000_00, overbilledMinor: 0,
    });
    const found = listFindings(projectId).map((f) => [f.type, f.differenceMinor, f.title.split(":")[0]]);
    expect(found).toHaveLength(5);
    expect(found).toEqual(expect.arrayContaining([
      ["missing_milestone_invoice", 15_000_00, "M4"],
      ["unbilled_amendment", 6_000_00, "CO-2"],
      ["underbilled", 2_000_00, "M2"],
      ["insufficient_evidence", 4_500_00, "CO-4"],
      ["scope_exposure", null, "Possible out-of-scope work"],
    ]));
    expect(totalFindings(listFindings(projectId)).potentialMinor).toBe(23_000_00);
  });

  it("cites the contract and the acceptance for each missed amount", () => {
    const finding = listFindings(projectId).find((f) => f.type === "missing_milestone_invoice")!;
    const { citations } = getFinding(projectId, finding.id);
    expect(citations.map((c) => c.role)).toEqual(["Contract terms", "Delivery evidence", "Acceptance evidence"]);
    expect(citations.every((c) => c.quoteVerified && c.filename && c.location)).toBe(true);
    expect(citations[0]?.location).toBe("Page 2, Clause 4.4");
  });

  it("keeps decisions and does not duplicate findings when run again", () => {
    const finding = listFindings(projectId).find((f) => f.type === "missing_milestone_invoice")!;
    reviewFinding(projectId, finding.id, "confirm", "Checked with finance");
    runReconciliation(projectId);
    expect(listFindings(projectId)).toHaveLength(5);
    expect(totalFindings(listFindings(projectId))).toMatchObject({ potentialMinor: 8_000_00, confirmedMinor: 15_000_00, identifiedMinor: 23_000_00 });
  });
});
