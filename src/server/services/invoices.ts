import "server-only";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { DATE_FORMATS } from "@/lib/dates";
import {
  INVOICE_FIELDS, invoiceFingerprint, normalizeInvoiceNumber, parseInvoiceRows, readCsv, suggestMapping,
  type ColumnMapping, type CsvTable, type ImportIssue, type InvoiceParse, type ParsedInvoiceRow,
} from "@/lib/invoice-csv";
import { parseMoney } from "@/lib/money";
import { INVOICE_STATUSES } from "@/lib/types";
import { getDb } from "@/server/db/client";
import { documents, invoiceImports, invoiceLineItems, invoices } from "@/server/db/schema";
import { NotFoundError, UserError } from "@/server/errors";
import { getDocument, getSections } from "./documents";
import { suggestLineMatches } from "./evidence";
import { audit, inputsChanged, requireProject } from "./shared";

export const mappingInput = z.object({
  ...Object.fromEntries(INVOICE_FIELDS.map((f) => [f.key, z.string().max(200).optional()])),
  dateFormat: z.enum(DATE_FORMATS),
}) as unknown as z.ZodType<ColumnMapping>;

function readInvoiceFile(projectId: string, documentId: string): CsvTable {
  const document = getDocument(projectId, documentId);
  if (document.category !== "invoice_export") throw new UserError("This document is not an invoice export.");
  return readCsv(getSections(projectId, documentId).map((s) => s.text).join("\n"));
}

type Plan = InvoiceParse & { fresh: Map<string, ParsedInvoiceRow[]>; repeated: string[]; conflicts: string[] };

/** Compares a parsed file with invoices already in the project. Nothing is written. */
function planImport(projectId: string, documentId: string, mapping: ColumnMapping): Plan {
  const project = requireProject(projectId);
  const parsed = parseInvoiceRows(readInvoiceFile(projectId, documentId), mapping, project.currency);
  const issues = [...parsed.issues];
  const fresh = new Map<string, ParsedInvoiceRow[]>();
  const repeated: string[] = [];
  const conflicts: string[] = [];
  let duplicateRows = parsed.duplicateRows;
  const existing = listInvoices(projectId);
  for (const [key, rows] of Map.groupBy(parsed.rows, (r) => normalizeInvoiceNumber(r.invoiceNumber))) {
    const first = rows[0]!;
    if (rows.some((r) => r.invoiceDate !== first.invoiceDate)) issues.push({ row: first.rowNumber, level: "warning", message: `Invoice ${first.invoiceNumber} has more than one date. The first is used.` });
    if (rows.some((r) => r.status !== first.status)) {
      issues.push({ row: first.rowNumber, level: "error", message: `Invoice ${first.invoiceNumber} has conflicting statuses and was not imported.` });
      continue;
    }
    const match = existing.find((i) => i.numberKey === key);
    if (!match) { fresh.set(key, rows); continue; }
    // Compare with the original file content, so later corrections do not turn a repeat into a conflict.
    if (invoiceFingerprint(match.lines.map((l) => ({ description: l.rawRow, amountMinor: 0 }))) === invoiceFingerprint(rows.map((r) => ({ description: r.rawRow, amountMinor: 0 })))
      || invoiceFingerprint(match.lines) === invoiceFingerprint(rows)) {
      repeated.push(first.invoiceNumber);
      duplicateRows += rows.length;
      issues.push({ row: first.rowNumber, level: "warning", message: `Invoice ${first.invoiceNumber} is already imported. Skipped.` });
    } else {
      conflicts.push(first.invoiceNumber);
      issues.push({ row: first.rowNumber, level: "error", message: `Invoice ${first.invoiceNumber} is already imported with different lines. Not imported. Correct the existing invoice or remove its file first.` });
    }
  }
  return { ...parsed, issues, duplicateRows, fresh, repeated, conflicts };
}

export type ImportPreview = {
  rows: ParsedInvoiceRow[]; issues: ImportIssue[]; totalRows: number; newInvoices: number; repeatedInvoices: number; duplicateRows: number; canImport: boolean;
};

export function getCsvShape(projectId: string, documentId: string): { headers: string[]; mapping: ColumnMapping; sample: string[][] } {
  const table = readInvoiceFile(projectId, documentId);
  return { headers: table.headers, mapping: suggestMapping(table.headers), sample: table.records.slice(0, 3).map((r) => table.headers.map((h) => r.values[h] ?? "")) };
}

export function previewImport(projectId: string, documentId: string, raw: ColumnMapping): ImportPreview {
  const plan = planImport(projectId, documentId, mappingInput.parse(raw));
  return {
    rows: plan.rows.slice(0, 50), issues: plan.issues, totalRows: plan.totalRows, newInvoices: plan.fresh.size,
    repeatedInvoices: plan.repeated.length, duplicateRows: plan.duplicateRows, canImport: plan.rows.length > 0,
  };
}

export function commitImport(projectId: string, documentId: string, raw: ColumnMapping) {
  const mapping = mappingInput.parse(raw);
  const db = getDb();
  if (db.select({ id: invoiceImports.id }).from(invoiceImports).where(and(eq(invoiceImports.projectId, projectId), eq(invoiceImports.documentId, documentId))).get()) {
    throw new UserError("This file has already been imported.");
  }
  const plan = planImport(projectId, documentId, mapping);
  if (!plan.rows.length) throw new UserError("No rows could be imported. Check the column mapping and date format.");
  const project = requireProject(projectId);
  const importedRows = [...plan.fresh.values()].reduce((sum, rows) => sum + rows.length, 0);
  const errorRows = plan.issues.filter((i) => i.level === "error").length;
  const record = db.transaction((tx) => {
    const created = tx.insert(invoiceImports).values({
      projectId, documentId, mapping, status: errorRows ? "incomplete" : "complete", totalRows: plan.totalRows,
      importedRows, duplicateRows: plan.duplicateRows, errorRows, issues: plan.issues,
    }).returning().get();
    for (const [numberKey, rows] of plan.fresh) {
      const first = rows[0]!;
      const invoice = tx.insert(invoices).values({
        projectId, importId: created.id, number: first.invoiceNumber, numberKey, invoiceDate: first.invoiceDate,
        currency: project.currency, status: first.status, isCredit: rows.every((r) => r.isCredit),
      }).returning().get();
      for (const row of rows) {
        tx.insert(invoiceLineItems).values({ projectId, invoiceId: invoice.id, documentId, rowNumber: row.rowNumber, rawRow: row.rawRow, description: row.description, amountMinor: row.amountMinor }).run();
      }
    }
    inputsChanged(tx, projectId);
    audit(tx, projectId, "Invoice export imported", { subjectId: created.id, detail: `${importedRows} new, ${plan.duplicateRows} repeated, ${errorRows} failed` });
    return created;
  });
  suggestLineMatches(projectId);
  return record;
}

export function listImports(projectId: string) {
  return getDb().select({ record: invoiceImports, filename: documents.filename }).from(invoiceImports).innerJoin(documents, eq(documents.id, invoiceImports.documentId))
    .where(eq(invoiceImports.projectId, projectId)).orderBy(asc(invoiceImports.createdAt)).all().map((r) => ({ ...r.record, filename: r.filename }));
}

export function listInvoices(projectId: string) {
  const db = getDb();
  const lines = Map.groupBy(db.select().from(invoiceLineItems).where(eq(invoiceLineItems.projectId, projectId)).orderBy(asc(invoiceLineItems.rowNumber)).all(), (l) => l.invoiceId);
  return db.select().from(invoices).where(eq(invoices.projectId, projectId)).orderBy(asc(invoices.invoiceDate), asc(invoices.number)).all()
    .map((invoice) => ({ ...invoice, lines: lines.get(invoice.id) ?? [] }));
}
export type InvoiceRow = ReturnType<typeof listInvoices>[number];

export function acknowledgeImport(projectId: string, importId: string, note: string): void {
  const reason = note.trim().slice(0, 500);
  if (!reason) throw new UserError("Explain why the failed rows do not affect the assessment.");
  getDb().transaction((tx) => {
    const result = tx.update(invoiceImports).set({ acknowledgedNote: reason }).where(and(eq(invoiceImports.projectId, projectId), eq(invoiceImports.id, importId))).run();
    if (!result.changes) throw new NotFoundError("The import");
    inputsChanged(tx, projectId);
    audit(tx, projectId, "Failed import rows acknowledged", { subjectId: importId });
  });
}

export const lineInput = z.object({ description: z.string().trim().min(1, "Enter a description").max(500), amount: z.string(), status: z.enum(INVOICE_STATUSES), excluded: z.boolean() });

export function updateLine(projectId: string, lineId: string, raw: z.input<typeof lineInput>): void {
  const input = lineInput.parse(raw);
  const db = getDb();
  const line = db.select({ line: invoiceLineItems, currency: invoices.currency }).from(invoiceLineItems).innerJoin(invoices, eq(invoices.id, invoiceLineItems.invoiceId))
    .where(and(eq(invoiceLineItems.projectId, projectId), eq(invoiceLineItems.id, lineId))).get();
  if (!line) throw new NotFoundError("The invoice line");
  const amount = parseMoney(input.amount, line.currency);
  if (!amount.ok) throw new UserError(amount.error);
  db.transaction((tx) => {
    tx.update(invoiceLineItems).set({ description: input.description, amountMinor: amount.minor, excluded: input.excluded, edited: true }).where(eq(invoiceLineItems.id, lineId)).run();
    tx.update(invoices).set({ status: input.status }).where(eq(invoices.id, line.line.invoiceId)).run();
    inputsChanged(tx, projectId);
    audit(tx, projectId, "Invoice line corrected", { subjectId: lineId });
  });
}
