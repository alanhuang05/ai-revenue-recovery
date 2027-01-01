import { describe, expect, it } from "vitest";
import { csvCell, parseInvoiceRows, readCsv, suggestMapping } from "@/lib/invoice-csv";

const run = (csv: string, currency = "USD") => {
  const table = readCsv(csv);
  return parseInvoiceRows(table, suggestMapping(table.headers), currency);
};
const HEAD = "Invoice No,Date,Type,Line,Description,Amount,Currency,Status\n";

describe("invoice CSV", () => {
  it("maps common headers and reads quoted amounts", () => {
    const { rows, issues } = run(`${HEAD}INV-1,2026-01-05,Invoice,1,"Design, phase 1","1,500.00",USD,Paid\n`);
    expect(issues).toEqual([]);
    expect(rows[0]).toMatchObject({ rowNumber: 2, invoiceNumber: "INV-1", description: "Design, phase 1", amountMinor: 150000, status: "paid", isCredit: false });
  });
  it("makes credit notes negative whichever sign the export uses", () => {
    const { rows } = run(`${HEAD}CN-1,2026-01-05,Credit note,1,A,100,USD,Issued\nCN-2,2026-01-05,Credit note,1,A,-100,USD,Issued\n`);
    expect(rows.map((r) => r.amountMinor)).toEqual([-10000, -10000]);
  });
  it("reports unreadable rows instead of dropping them silently", () => {
    const { rows, issues } = run(`${HEAD}INV-1,05/01/2026,Invoice,1,A,100,USD,Paid\nINV-2,2026-01-05,Invoice,1,A,abc,USD,Paid\nINV-3,2026-01-05,Invoice,1,A,100,EUR,Paid\n,2026-01-05,Invoice,1,A,100,USD,Paid\n`);
    expect(rows).toEqual([]);
    expect(issues.filter((i) => i.level === "error").map((i) => i.row)).toEqual([2, 3, 4, 5]);
  });
  it("skips exact repeats but keeps similar lines with a warning", () => {
    const repeated = run(`${HEAD}INV-1,2026-01-05,Invoice,1,A,100,USD,Paid\nINV-1,2026-01-05,Invoice,1,A,100,USD,Paid\nINV-1,2026-01-05,Invoice,2,A,100,USD,Paid\n`);
    expect(repeated.rows).toHaveLength(2);
    expect(repeated.duplicateRows).toBe(1);
    expect(repeated.issues.at(-1)?.message).toMatch(/Exclude the line/);
  });
  it("requires the essential columns", () => {
    expect(run("a,b\n1,2\n").issues[0]?.message).toMatch(/Invoice number/);
  });
  it("neutralises spreadsheet formulas in exports", () => {
    expect(csvCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(csvCell("-1500.00")).toBe("-1500.00");
    expect(csvCell('a "b", c')).toBe('"a ""b"", c"');
  });
});
