import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { loadDemoProject } from "@/demo/load";
import { findings, INVOICE_LINES, result, totals } from "@/demo/showcase";
import { listFindings } from "@/server/services/findings";
import { listInvoices } from "@/server/services/invoices";
import { runReconciliation } from "@/server/services/reconciliation";

describe("public page figures", () => {
  it("match the demo project after a real reconciliation", async () => {
    const projectId = await loadDemoProject();
    const { details } = runReconciliation(projectId);
    // The stored result has been through JSON, which drops the sign of zero.
    expect(JSON.parse(JSON.stringify(result.summary))).toEqual(details.summary);
    const bare = ({ ref, expectedMinor, invoicedMinor, remainingMinor, state }: (typeof result.positions)[number]) => ({ ref, expectedMinor, invoicedMinor, remainingMinor, state });
    expect(result.positions.map(bare)).toEqual(details.positions!.map(bare));
    const key = (f: { title: string; type: string; differenceMinor: number | null }) => `${f.type}|${f.title}|${f.differenceMinor}`;
    expect(result.findings.map(key).sort()).toEqual(listFindings(projectId).map(key).sort());
    expect(INVOICE_LINES.map(([number, , description]) => `${number} ${description}`).sort())
      .toEqual(listInvoices(projectId).flatMap((i) => i.lines.map((l) => `${i.number} ${l.description}`)).sort());
  });

  it("states the documented amounts and leaves the ambiguous change order out", () => {
    expect(totals).toEqual({ contracted: "$118,000", invoiced: "$90,000", missed: "$23,000", pending: "$5,000" });
    expect(findings.map((f) => [f.ref, f.difference])).toEqual([["M4", "$15,000"], ["CO-2", "$6,000"], ["M2", "$2,000"]]);
  });

  it("quotes acceptance messages that are in the source file", () => {
    const source = fs.readFileSync("demo/acme/07-acceptance-correspondence.txt", "utf8");
    for (const f of findings) expect(source).toContain(f.acceptance.quote);
  });
});
