import type { Metadata } from "next";
import Link from "next/link";
import { acknowledgeImport, matchLine, setCoverage, setLinkStatus, suggestMatches, updateLine } from "@/app/actions";
import { ActionForm } from "@/components/form";
import { Disclosure, Empty, Field, Money, Notice, Options, PageHeader, Panel, Tag } from "@/components/ui";
import { formatDate } from "@/lib/dates";
import { COVERAGE_LABEL, INVOICE_STATUS_LABEL } from "@/lib/labels";
import { toDecimalString } from "@/lib/money";
import { listObligations } from "@/server/services/contracts";
import { listDocuments } from "@/server/services/documents";
import { listLinks } from "@/server/services/evidence";
import { listImports, listInvoices } from "@/server/services/invoices";
import { getProject } from "@/server/services/projects";
import { StaleNotice } from "@/components/stale";
import { orNotFound } from "../load";

export const metadata: Metadata = { title: "Invoices" };

export default async function Invoices({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const project = orNotFound(() => getProject(projectId));
  const imports = listImports(projectId);
  const importedIds = new Set(imports.map((i) => i.documentId));
  const waiting = listDocuments(projectId).filter((d) => d.category === "invoice_export" && d.parseStatus === "parsed" && !importedIds.has(d.id));
  const invoices = listInvoices(projectId);
  const obligations = listObligations(projectId).filter((o) => o.reviewStatus !== "rejected");
  const refs = new Map(obligations.map((o) => [o.id, o]));
  const links = listLinks(projectId).filter((l) => l.invoiceLineId && refs.has(l.obligationId));
  const total = invoices.filter((i) => i.status !== "draft" && i.status !== "void").flatMap((i) => i.lines).filter((l) => !l.excluded).reduce((sum, l) => sum + l.amountMinor, 0);
  return (
    <>
      <PageHeader title="Invoices" description="Invoiced amounts only. Quorent does not track whether an invoice was paid." />
      <StaleNotice projectId={projectId} />
      {waiting.map((d) => <Notice key={d.id} tone="caution" title={`${d.filename} has not been imported`}><Link className="link" href={`/projects/${projectId}/invoices/import/${d.id}`}>Map columns and import</Link></Notice>)}

      <Panel title="Export coverage" description="A missing invoice only matters if the export is complete. Without your attestation, gaps are reported as insufficient evidence."
        actions={<Tag tone={project.coverageStatus === "complete" ? "accent" : "caution"} icon={project.coverageStatus === "complete" ? "check" : undefined}>{COVERAGE_LABEL[project.coverageStatus]}</Tag>}>
        {project.coverageStatus === "unknown" && <p className="text-sm">Ask finance whether the export holds every invoice and credit for this customer, then record the answer here.</p>}
        {project.coverageStart && <p className="text-sm">{formatDate(project.coverageStart)} to {formatDate(project.coverageEnd)}</p>}
        {project.coverageNote && <p className="text-sm text-muted">{project.coverageNote}</p>}
        <div className="mt-2"><Disclosure summary="Set coverage">
          <ActionForm action={setCoverage} hidden={{ projectId }} submit="Save coverage">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Completeness"><select className="field" name="status" defaultValue={project.coverageStatus}><Options labels={COVERAGE_LABEL} /></select></Field>
              <Field label="Covers from"><input className="field" type="date" name="start" defaultValue={project.coverageStart ?? project.periodStart} /></Field>
              <Field label="Covers to"><input className="field" type="date" name="end" defaultValue={project.coverageEnd ?? project.periodEnd} /></Field>
              <Field className="sm:col-span-3" label="Basis" hint="For example: full customer ledger exported by finance, including credits and voids"><input className="field" name="note" defaultValue={project.coverageNote ?? ""} /></Field>
            </div>
          </ActionForm>
        </Disclosure></div>
      </Panel>

      <Panel title="Imports" flush>
        {imports.length === 0 ? <Empty icon="invoices" title="No invoices imported"><Link className="link" href={`/projects/${projectId}/documents`}>Upload a CSV</Link> in the invoice export category.</Empty> : imports.map((i) => (
          <div key={i.id} className="border-b border-line px-4 py-4 last:border-0 sm:px-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-medium break-all">{i.filename}</p>
              <Tag icon={i.status === "complete" ? "check" : undefined} tone={i.status === "complete" ? "positive" : i.acknowledgedNote ? "neutral" : "danger"}>{i.status === "complete" ? "Imported" : i.acknowledgedNote ? "Incomplete, acknowledged" : "Incomplete"}</Tag>
            </div>
            <p className="text-sm text-muted">{i.totalRows} rows: {i.importedRows} imported, {i.duplicateRows} repeated and skipped, {i.errorRows} failed.</p>
            {i.issues.length > 0 && <ul className="mt-2 space-y-1 text-sm">{i.issues.map((issue, n) => <li key={n} className={issue.level === "error" ? "text-danger" : ""}>{issue.row ? `Row ${issue.row}: ` : ""}{issue.message}</li>)}</ul>}
            {i.status !== "complete" && !i.acknowledgedNote && (
              <div className="mt-2"><Disclosure summary="These rows do not affect the assessment">
                <ActionForm action={acknowledgeImport} hidden={{ projectId, importId: i.id }} submit="Acknowledge"><Field label="Why not"><input className="field" name="note" required /></Field></ActionForm>
              </Disclosure></div>
            )}
            {i.acknowledgedNote && <p className="mt-1 text-sm">Acknowledged: {i.acknowledgedNote}</p>}
          </div>
        ))}
      </Panel>

      <Panel title="Invoice lines" description="Each line should be matched to the obligation it bills, or marked as unrelated." flush
        actions={invoices.length ? <ActionForm action={suggestMatches} hidden={{ projectId }} submit="Suggest matches by reference" pendingLabel="Checking…" size="sm" tone="secondary" /> : undefined}>
        {invoices.length === 0 ? <Empty icon="invoices" title="No invoice lines">Lines appear here once an export has been imported.</Empty> : (
          <div className="overflow-x-auto">
            <table className="table min-w-[860px]">
              <thead><tr><th>Invoice</th><th className="w-[38%]">Description</th><th>Status</th><th>Obligation</th><th className="right">Amount</th></tr></thead>
              <tbody>
                {invoices.flatMap((invoice) => invoice.lines.map((line) => {
                  const own = links.filter((l) => l.invoiceLineId === line.id && l.status !== "rejected");
                  const counted = !line.excluded && invoice.status !== "draft" && invoice.status !== "void";
                  return (
                    <tr key={line.id} className={counted ? "" : "text-muted"}>
                      <td><strong className="font-semibold whitespace-nowrap">{invoice.number}</strong><div className="whitespace-nowrap text-muted">{formatDate(invoice.invoiceDate)}</div>{invoice.isCredit && <Tag>Credit</Tag>}</td>
                      <td>
                        {line.description}{line.edited && <span className="text-muted"> (corrected)</span>}
                        <Disclosure summary={`Match or correct ${invoice.number}`}>
                          <div className="space-y-6">
                            <ActionForm action={matchLine} hidden={{ projectId, lineId: line.id }} submit="Save match" tone="secondary">
                              <p className="mb-2 text-sm text-muted">Enter amounts only if the line covers more than one obligation.</p>
                              {[0, 1, 2].map((n) => (
                                <div key={n} className="mb-2 grid grid-cols-[1fr_8rem] gap-2">
                                  <select aria-label={`Obligation ${n + 1}`} className="field" name="obligationId" defaultValue={own[n]?.obligationId ?? ""}><option value="">{n ? "No further obligation" : "Not matched"}</option>{obligations.map((o) => <option key={o.id} value={o.id}>{o.ref}: {o.description}</option>)}</select>
                                  <input aria-label={`Amount for obligation ${n + 1}`} className="field num" name="splitAmount" placeholder="Whole line" defaultValue={own[n]?.allocatedMinor != null ? toDecimalString(own[n]!.allocatedMinor!, invoice.currency) : ""} />
                                </div>
                              ))}
                              <label className="flex min-h-10 items-center gap-2.5 text-sm"><input type="checkbox" name="unrelated" defaultChecked={line.unrelated} />Not related to any obligation here</label>
                            </ActionForm>
                            <div className="border-t border-line pt-4">
                              <ActionForm action={updateLine} hidden={{ projectId, lineId: line.id }} submit="Save correction" tone="secondary">
                                <div className="grid gap-3 sm:grid-cols-2">
                                  <Field className="sm:col-span-2" label="Description"><input className="field" name="description" defaultValue={line.description} /></Field>
                                  <Field label="Amount"><input className="field num" name="amount" defaultValue={toDecimalString(line.amountMinor, invoice.currency)} /></Field>
                                  <Field label="Invoice status"><select className="field" name="status" defaultValue={invoice.status}><Options labels={INVOICE_STATUS_LABEL} /></select></Field>
                                </div>
                                <label className="mt-3 flex min-h-10 items-center gap-2.5 text-sm"><input type="checkbox" name="excluded" defaultChecked={line.excluded} />Leave this line out as a repeat</label>
                              </ActionForm>
                            </div>
                          </div>
                        </Disclosure>
                      </td>
                      <td>{INVOICE_STATUS_LABEL[invoice.status]}{line.excluded && <div>Left out</div>}</td>
                      <td>
                        {own.length === 0 && (line.unrelated ? "Unrelated" : <Tag tone="caution">Not matched</Tag>)}
                        {own.map((l) => (
                          <div key={l.id} className="mb-1">
                            <strong className="font-semibold">{refs.get(l.obligationId)!.ref}</strong>{l.allocatedMinor !== null && <> <Money minor={l.allocatedMinor} currency={invoice.currency} /></>}{" "}
                            {l.status === "suggested" && (
                              <><Tag tone="caution">Suggested</Tag>
                                <div className="mt-1 flex gap-1">
                                  <ActionForm action={setLinkStatus} hidden={{ projectId, linkId: l.id, status: "confirmed" }} submit="Confirm" size="sm" tone="secondary" label={`Confirm match of ${invoice.number} to ${refs.get(l.obligationId)!.ref}`} />
                                  <ActionForm action={setLinkStatus} hidden={{ projectId, linkId: l.id, status: "rejected" }} submit="Reject" size="sm" tone="secondary" label={`Reject match of ${invoice.number} to ${refs.get(l.obligationId)!.ref}`} />
                                </div></>
                            )}
                          </div>
                        ))}
                      </td>
                      <td className="right"><Money minor={line.amountMinor} currency={invoice.currency} className={counted ? "" : "line-through"} /></td>
                    </tr>
                  );
                }))}
              </tbody>
              <tfoot><tr className="font-semibold"><td colSpan={4}>Total invoiced, net of credits. Drafts, voids and excluded lines are not counted.</td><td className="right"><Money minor={total} currency={project.currency} /></td></tr></tfoot>
            </table>
          </div>
        )}
      </Panel>
    </>
  );
}
