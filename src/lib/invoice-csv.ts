import Papa from "papaparse";
import { parseDate, type DateFormat } from "./dates";
import { parseMoney } from "./money";
import type { InvoiceStatus } from "./types";

export const INVOICE_FIELDS = [
  { key: "invoiceNumber", label: "Invoice number", required: true, aliases: ["invoice_number", "invoice_no", "invoice", "number", "invoice_id", "doc_number", "num"] },
  { key: "invoiceDate", label: "Invoice date", required: true, aliases: ["invoice_date", "date", "issue_date", "issued", "txn_date"] },
  { key: "description", label: "Line description", required: true, aliases: ["line_description", "description", "memo", "item_description", "details", "item"] },
  { key: "amount", label: "Line amount", required: true, aliases: ["line_amount", "amount", "line_total", "net_amount", "amount_excl_tax"] },
  { key: "currency", label: "Currency", required: false, aliases: ["currency", "currency_code"] },
  { key: "status", label: "Status", required: false, aliases: ["status", "invoice_status"] },
  { key: "documentType", label: "Type (invoice or credit)", required: false, aliases: ["type", "document_type", "transaction_type"] },
  { key: "lineNumber", label: "Line number", required: false, aliases: ["line_number", "line", "line_no"] },
] as const;
export type InvoiceField = (typeof INVOICE_FIELDS)[number]["key"];
export type ColumnMapping = Partial<Record<InvoiceField, string>> & { dateFormat: DateFormat };

export type ImportIssue = { row: number | null; level: "error" | "warning"; message: string };
export type ParsedInvoiceRow = {
  rowNumber: number;
  invoiceNumber: string;
  invoiceDate: string;
  description: string;
  amountMinor: number;
  status: InvoiceStatus;
  isCredit: boolean;
  lineNumber: string | null;
  rawRow: string;
};
export type InvoiceParse = { rows: ParsedInvoiceRow[]; issues: ImportIssue[]; totalRows: number; duplicateRows: number };
export type CsvTable = { headers: string[]; records: { rowNumber: number; values: Record<string, string>; raw: string }[]; errors: string[] };

const slug = (text: string) => text.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");

export function readCsv(text: string): CsvTable {
  const result = Papa.parse<string[]>(text.replace(/^\ufeff/, ""), { skipEmptyLines: "greedy" });
  const errors = result.errors.filter((e) => e.type !== "Delimiter").map((e) => `Row ${(e.row ?? 0) + 1}: ${e.message}`);
  const [headerRow, ...body] = result.data;
  const headers = (headerRow ?? []).map((h) => h.trim());
  if (headers.length < 2) errors.push("The file needs a header row with at least two columns");
  if (headers.some((h) => !h)) errors.push("Every column needs a header");
  if (new Set(headers).size !== headers.length) errors.push("Column headers must be unique");
  const records = body.map((cells, index) => ({
    rowNumber: index + 2,
    values: Object.fromEntries(headers.map((h, i) => [h, (cells[i] ?? "").trim()])),
    raw: cells.join(", "),
  }));
  return { headers, records, errors };
}

export function suggestMapping(headers: readonly string[]): ColumnMapping {
  const mapping: ColumnMapping = { dateFormat: "iso" };
  const used = new Set<string>();
  for (const field of INVOICE_FIELDS) {
    for (const alias of field.aliases) {
      const header = headers.find((h) => slug(h) === alias && !used.has(h));
      if (header) {
        mapping[field.key] = header;
        used.add(header);
        break;
      }
    }
  }
  return mapping;
}

export function normalizeInvoiceNumber(value: string): string {
  return value.trim().toUpperCase().replace(/\s+/g, "");
}

function parseStatus(value: string): InvoiceStatus {
  const s = slug(value);
  if (["draft", "pending", "proforma", "unsent"].includes(s)) return "draft";
  if (["void", "voided", "cancelled", "canceled", "deleted"].includes(s)) return "void";
  if (["paid", "closed", "applied"].includes(s)) return "paid";
  if (["issued", "sent", "open", "overdue", "unpaid", "partially_paid", "partial", "approved", "authorised", "authorized"].includes(s)) return "issued";
  return "unknown";
}

export function parseInvoiceRows(table: CsvTable, mapping: ColumnMapping, currency: string): InvoiceParse {
  const issues: ImportIssue[] = table.errors.map((message) => ({ row: null, level: "error", message }));
  const missing = INVOICE_FIELDS.filter((f) => f.required && !(mapping[f.key] && table.headers.includes(mapping[f.key]!)));
  if (missing.length) {
    issues.push({ row: null, level: "error", message: `Map these required columns: ${missing.map((f) => f.label).join(", ")}` });
    return { rows: [], issues, totalRows: table.records.length, duplicateRows: 0 };
  }
  if (!mapping.currency) issues.push({ row: null, level: "warning", message: `No currency column is mapped. Amounts are read as ${currency}.` });
  if (!mapping.status) issues.push({ row: null, level: "warning", message: "No status column is mapped. Draft or void invoices cannot be detected." });

  const rows: ParsedInvoiceRow[] = [];
  const seenExact = new Map<string, number>();
  const seenLoose = new Map<string, number>();
  let duplicateRows = 0;
  for (const record of table.records) {
    const get = (field: InvoiceField) => (mapping[field] ? (record.values[mapping[field]!] ?? "") : "");
    const fail = (message: string) => issues.push({ row: record.rowNumber, level: "error", message });
    const invoiceNumber = get("invoiceNumber");
    const description = get("description");
    const invoiceDate = parseDate(get("invoiceDate"), mapping.dateFormat);
    const rowCurrency = get("currency").toUpperCase();
    const amount = parseMoney(get("amount"), currency);
    if (!invoiceNumber) { fail("Invoice number is missing"); continue; }
    if (!description) { fail("Line description is missing"); continue; }
    if (!invoiceDate) { fail(`"${get("invoiceDate")}" does not match the selected date format`); continue; }
    if (mapping.currency && rowCurrency !== currency) { fail(`Currency is "${rowCurrency || "blank"}", but this project uses ${currency}`); continue; }
    if (!amount.ok) { fail(amount.error); continue; }

    const isCredit = /credit/i.test(get("documentType")) || amount.minor < 0;
    const amountMinor = isCredit ? -Math.abs(amount.minor) : amount.minor;
    const status = parseStatus(get("status"));
    if (mapping.status && status === "unknown") {
      issues.push({ row: record.rowNumber, level: "warning", message: `Status "${get("status")}" is not recognised. The line is counted as invoiced.` });
    }
    const lineNumber = get("lineNumber") || null;
    const loose = [normalizeInvoiceNumber(invoiceNumber), invoiceDate, description, amountMinor].join("\u0000");
    const exact = `${loose}\u0000${lineNumber}`;
    if (lineNumber && seenExact.has(exact)) {
      duplicateRows += 1;
      issues.push({ row: record.rowNumber, level: "warning", message: `Exact repeat of row ${seenExact.get(exact)}. Skipped.` });
      continue;
    }
    if (seenLoose.has(loose)) {
      issues.push({ row: record.rowNumber, level: "warning", message: `Same invoice, description and amount as row ${seenLoose.get(loose)}. Imported. Exclude the line if it is a repeat.` });
    }
    seenExact.set(exact, record.rowNumber);
    seenLoose.set(loose, record.rowNumber);
    rows.push({ rowNumber: record.rowNumber, invoiceNumber, invoiceDate, description, amountMinor, status, isCredit, lineNumber, rawRow: record.raw });
  }
  return { rows, issues, totalRows: table.records.length, duplicateRows };
}

/** Identifies an invoice's content regardless of row order, to tell a repeat export from a changed invoice. */
export function invoiceFingerprint(lines: readonly { description: string; amountMinor: number }[]): string {
  return lines.map((l) => `${l.description.trim().toLowerCase()}|${l.amountMinor}`).sort().join("\n");
}

/** Prefixes cells that a spreadsheet would run as a formula, then quotes as needed. Plain numbers are left alone. */
export function csvCell(value: string | number | null | undefined): string {
  let text = value === null || value === undefined ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(text) && !/^-?\d+(\.\d+)?$/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}
