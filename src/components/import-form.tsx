"use client";

import { useEffect, useState, useTransition } from "react";
import { commitImport, previewImport } from "@/app/actions";
import type { DateFormat } from "@/lib/dates";
import { INVOICE_FIELDS, type ColumnMapping } from "@/lib/invoice-csv";
import { INVOICE_STATUS_LABEL } from "@/lib/labels";
import type { ImportPreview } from "@/server/services/invoices";
import { buttonClass } from "./styles";
import { Field, Money, Notice, Panel } from "./ui";

export function ImportForm({ projectId, documentId, currency, headers, mapping: initial, sample }: {
  projectId: string; documentId: string; currency: string; headers: string[]; mapping: ColumnMapping; sample: string[][];
}) {
  const [mapping, setMapping] = useState(initial);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [importing, startImport] = useTransition();

  useEffect(() => {
    let current = true;
    void previewImport(projectId, documentId, mapping).then((result) => {
      if (!current) return;
      setPreview(result.ok ? result.preview : null);
      setError(result.ok ? null : result.error);
    });
    return () => { current = false; };
  }, [projectId, documentId, mapping]);

  const errors = preview?.issues.filter((i) => i.level === "error").length ?? 0;
  return (
    <>
      <Panel title="Match columns" description="Check what was detected and correct it if needed. Columns marked optional can be left out.">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {INVOICE_FIELDS.map((f) => (
            <Field key={f.key} label={f.required ? f.label : `${f.label} (optional)`}>
              <select className="field" value={mapping[f.key] ?? ""} onChange={(e) => setMapping({ ...mapping, [f.key]: e.target.value || undefined })}>
                <option value="">Not in this file</option>
                {headers.map((h, i) => <option key={h} value={h}>{h}{sample[0]?.[i] ? ` (${sample[0][i].slice(0, 30)})` : ""}</option>)}
              </select>
            </Field>
          ))}
          <Field label="Date format">
            <select className="field" value={mapping.dateFormat} onChange={(e) => setMapping({ ...mapping, dateFormat: e.target.value as DateFormat })}>
              <option value="iso">2026-03-31</option><option value="mdy">03/31/2026 (month first)</option><option value="dmy">31/03/2026 (day first)</option>
            </select>
          </Field>
        </div>
      </Panel>
      {!preview && !error && <p role="status" className="flex items-center gap-2 text-sm text-muted"><span aria-hidden="true" className="size-3.5 animate-spin rounded-full border-2 border-brand border-r-transparent" />Checking rows…</p>}
      {error && <Notice tone="danger">{error}</Notice>}
      {preview && (
        <Panel title="Preview" description={`${preview.totalRows} rows. ${preview.newInvoices} new invoices, ${preview.repeatedInvoices} already imported, ${errors} ${errors === 1 ? "problem" : "problems"}.`} flush>
          {preview.issues.length > 0 && <ul className="space-y-1 border-b border-line bg-canvas px-4 py-3 text-sm sm:px-6">{preview.issues.map((i, n) => <li key={n} className={i.level === "error" ? "text-danger" : ""}>{i.row ? `Row ${i.row}: ` : ""}{i.message}</li>)}</ul>}
          {preview.rows.length > 0 && (
            <div className="overflow-x-auto">
              <table className="table min-w-[640px]">
                <thead><tr><th>Row</th><th>Invoice</th><th>Date</th><th>Description</th><th>Status</th><th className="right">Amount</th></tr></thead>
                <tbody>{preview.rows.map((r) => <tr key={r.rowNumber}><td className="num text-muted">{r.rowNumber}</td><td className="font-semibold whitespace-nowrap">{r.invoiceNumber}</td><td className="whitespace-nowrap">{r.invoiceDate}</td><td>{r.description}</td><td>{INVOICE_STATUS_LABEL[r.status]}</td><td className="right"><Money minor={r.amountMinor} currency={currency} /></td></tr>)}</tbody>
              </table>
            </div>
          )}
        </Panel>
      )}
      {errors > 0 && preview?.canImport && <Notice tone="caution" title="Some rows will not be imported">Until you deal with them, this export counts as incomplete and no missed billing will be reported.</Notice>}
      <button type="button" className={buttonClass()} disabled={!preview?.canImport || importing}
        onClick={() => startImport(async () => { const result = await commitImport(projectId, documentId, mapping); if (result && !result.ok) setError(result.error); })}>
        {importing ? "Importing…" : "Import invoices"}
      </button>
    </>
  );
}
