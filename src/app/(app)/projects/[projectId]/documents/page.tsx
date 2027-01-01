import type { Metadata } from "next";
import Link from "next/link";
import { removeDocument, startExtraction } from "@/app/actions";
import { ActionForm, AutoRefresh } from "@/components/form";
import { Empty, Notice, Panel, Tag } from "@/components/ui";
import { Uploader } from "@/components/upload";
import { formatTimestamp } from "@/lib/dates";
import { CATEGORY_LABEL } from "@/lib/labels";
import { getConfig } from "@/server/config";
import { getProviderStatus } from "@/server/llm";
import { listDocuments } from "@/server/services/documents";
import { extractableDocuments, latestExtraction } from "@/server/services/extraction";
import { listImports } from "@/server/services/invoices";
import { getProject } from "@/server/services/projects";
import { orNotFound } from "../load";

export const metadata: Metadata = { title: "Documents" };
const size = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);

export default async function Documents({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const project = orNotFound(() => getProject(projectId));
  const documents = listDocuments(projectId);
  const names = new Map(documents.map((d) => [d.id, d.filename]));
  const imported = new Set(listImports(projectId).map((i) => i.documentId));
  const provider = getProviderStatus();
  const readable = extractableDocuments(projectId);
  const run = latestExtraction(projectId);
  const running = run?.status === "running";
  return (
    <>
      <h1 className="sr-only">Documents</h1>
      <AutoRefresh active={running} />
      <Panel title="Add documents"><Uploader projectId={projectId} maxMb={getConfig().maxUploadMb} /></Panel>

      <Panel title="Source documents" flush>
        {documents.length === 0 ? <Empty title="No documents yet">Start with the signed contract and an invoice export.</Empty> : (
          <div className="overflow-x-auto">
            <table className="table min-w-[680px]">
              <thead><tr><th>File</th><th>Category</th><th>Text</th><th>Added</th><th><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>
                {documents.map((d) => (
                  <tr key={d.id}>
                    <td><Link className="link break-all" href={`/projects/${projectId}/documents/${d.id}`}>{d.filename}</Link><div className="text-muted">{size(d.sizeBytes)}</div></td>
                    <td>{CATEGORY_LABEL[d.category]}
                      {d.category === "invoice_export" && d.parseStatus === "parsed" && !imported.has(d.id) && <div><Link className="link" href={`/projects/${projectId}/invoices/import/${d.id}`}>Map columns and import</Link></div>}
                    </td>
                    <td><Tag tone={d.parseStatus === "parsed" ? "positive" : d.parseStatus === "failed" ? "danger" : "neutral"}>{d.parseStatus === "parsed" ? "Read" : d.parseStatus === "failed" ? "Not readable" : "Waiting"}</Tag>
                      {d.parseMessage && <p className="mt-1 max-w-xs text-[13px] text-muted">{d.parseMessage}</p>}
                    </td>
                    <td className="whitespace-nowrap">{formatTimestamp(d.createdAt)}</td>
                    <td className="right">
                      <ActionForm action={removeDocument} hidden={{ projectId, documentId: d.id }} submit="Remove" pendingLabel="Removing…" tone="danger" size="sm" label={`Remove ${d.filename}`}
                        confirm={{ title: `Remove ${d.filename}?`, body: "The file, its extracted text, and every obligation, evidence record, invoice and finding taken from it will be permanently deleted." }} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Panel title="Extract obligations and evidence" description="A language model proposes billing terms, delivery records, acceptances and matches. Nothing is accepted until you review it.">
        {run && (
          <div className="mb-5">
            <Notice tone={running ? "neutral" : run.status === "succeeded" ? "positive" : "caution"} title={running ? "Extraction is running" : run.status === "succeeded" ? "Last extraction finished" : run.status === "partial" ? "Last extraction finished with errors" : "Last extraction failed"}>
              <p>{run.provider}, {run.model}. Started {formatTimestamp(run.createdAt, true)}.{run.authorizedBy && ` Authorised by ${run.authorizedBy}.`}</p>
              {run.error && <p>{run.error}</p>}
              <ul>{run.details.documents?.filter((d) => d.outcome === "failed").map((d) => <li key={d.documentId}>{names.get(d.documentId) ?? "Removed document"}: {d.message}</li>)}</ul>
              {run.details.notes?.map((n) => <p key={n}>{n}</p>)}
            </Notice>
          </div>
        )}
        {project.isDemo ? <p>The demo uses prepared results for its own files, so extraction is not available here. Files you add to the demo can be reviewed by hand.</p>
          : !provider.available ? (
            <Notice title="Automatic extraction is unavailable">
              <p>{provider.reason} See the README to set one up. Without it, you can enter <Link className="link" href={`/projects/${projectId}/obligations`}>obligations</Link> and <Link className="link" href={`/projects/${projectId}/evidence`}>evidence</Link> by hand. Reconciliation works the same way.</p>
            </Notice>
          ) : !readable.length ? <p className="text-muted">Upload a readable contract, delivery or acceptance document first.</p> : (
            <ActionForm action={startExtraction} hidden={{ projectId, provider: `${provider.name}/${provider.model}` }} submit="Send and extract" pendingLabel="Starting…" disabled={running}>
              <Notice tone="caution" title={`The text of the selected documents will be sent to ${provider.name} (${provider.model})`}>
                Obligations, evidence and invoice line descriptions already in this project are also sent, to suggest matches.
              </Notice>
              <fieldset className="mt-4">
                <legend className="text-sm font-medium text-navy">Documents to send</legend>
                {readable.map((d) => <label key={d.id} className="mt-2 flex items-start gap-2"><input type="checkbox" name="documentIds" value={d.id} defaultChecked className="mt-1.5" /><span className="break-all">{d.filename}</span></label>)}
              </fieldset>
              <label className="mt-4 flex items-start gap-2 border-t border-line pt-4 font-medium"><input type="checkbox" name="authorized" required className="mt-1.5" /><span>I am authorised to send these documents to this provider.</span></label>
            </ActionForm>
          )}
      </Panel>
    </>
  );
}
