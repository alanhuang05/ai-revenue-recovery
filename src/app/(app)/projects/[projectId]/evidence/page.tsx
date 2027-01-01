import type { Metadata } from "next";
import Link from "next/link";
import { linkEvidence, reviewEvidence, saveEvidence, setLinkStatus } from "@/app/actions";
import { ActionForm } from "@/components/form";
import { Disclosure, Empty, Field, Options, PageHeader, Panel, Quote, RecordTag, Tag } from "@/components/ui";
import { Icon } from "@/components/icons";
import { formatDate } from "@/lib/dates";
import { DECISION_LABEL, DELIVERY_LABEL, SCOPE_LABEL } from "@/lib/labels";
import { listObligations } from "@/server/services/contracts";
import { listDocuments } from "@/server/services/documents";
import { listAcceptance, listDelivery, listLinks, type EvidenceKind } from "@/server/services/evidence";
import { getProject } from "@/server/services/projects";
import { StaleNotice } from "@/components/stale";
import { orNotFound } from "../load";

export const metadata: Metadata = { title: "Evidence" };
type Delivery = ReturnType<typeof listDelivery>[number];
type Acceptance = ReturnType<typeof listAcceptance>[number];
type Doc = { id: string; filename: string };

function EvidenceForm({ projectId, kind, documents, record }: { projectId: string; kind: EvidenceKind; documents: Doc[]; record?: Delivery | Acceptance }) {
  const delivery = record && "scope" in record ? record : undefined;
  const acceptance = record && "decision" in record ? record : undefined;
  return (
    <ActionForm action={saveEvidence} hidden={{ projectId, kind, evidenceId: record?.id ?? "" }} submit="Save and confirm" resetOnSuccess={!record}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Description"><input className="field" name="title" required defaultValue={record?.title} /></Field>
        <Field label={kind === "delivery" ? "Date delivered" : "Date of response"}><input className="field" type="date" name="date" defaultValue={record?.date ?? ""} /></Field>
        {kind === "delivery" ? (
          <>
            <Field label="Status"><select className="field" name="deliveryStatus" defaultValue={delivery?.status ?? "completed"}><Options labels={DELIVERY_LABEL} /></select></Field>
            <Field label="Scope"><select className="field" name="scope" defaultValue={delivery?.scope ?? "in_scope"}><Options labels={SCOPE_LABEL} /></select></Field>
          </>
        ) : (
          <>
            <Field label="Customer decision"><select className="field" name="decision" defaultValue={acceptance?.decision ?? "accepted"}><Options labels={DECISION_LABEL} /></select></Field>
            <Field label="Given by"><input className="field" name="acceptedBy" defaultValue={acceptance?.acceptedBy ?? ""} /></Field>
          </>
        )}
        <Field className="sm:col-span-2" label="Source document"><select className="field" name="documentId" required defaultValue={record?.documentId ?? ""}><option value="">Choose a document</option>{documents.map((d) => <option key={d.id} value={d.id}>{d.filename}</option>)}</select></Field>
        <Field className="sm:col-span-2" label="Exact quotation" hint="Copied from the document. It is checked against the source."><textarea className="field" name="quote" required rows={3} defaultValue={record?.quote ?? ""} /></Field>
      </div>
    </ActionForm>
  );
}

export default async function Evidence({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  orNotFound(() => getProject(projectId));
  const obligations = listObligations(projectId).filter((o) => o.reviewStatus !== "rejected");
  const refs = new Map(obligations.map((o) => [o.id, o]));
  const links = listLinks(projectId);
  const documents = listDocuments(projectId).filter((d) => d.parseStatus === "parsed" && d.category !== "invoice_export");
  const names = new Map(documents.map((d) => [d.id, d.filename]));

  const list = (kind: EvidenceKind, records: (Delivery | Acceptance)[]) => (
    <>
      {records.length === 0 && <Empty icon="evidence" title="None recorded">{documents.length ? "Extract evidence from your documents, or add it by hand." : "Upload delivery or acceptance documents first."}</Empty>}
      {records.map((r) => {
        const own = links.filter((l) => (kind === "delivery" ? l.deliveryId : l.acceptanceId) === r.id && refs.has(l.obligationId));
        return (
          <article key={r.id} aria-label={r.title} className={`border-b border-line px-4 py-5 sm:px-6 ${r.reviewStatus === "rejected" ? "bg-canvas" : ""}`}>
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <h3 className="text-base font-semibold">{r.title}</h3>
              <div className="flex flex-wrap gap-2">
                {"decision" in r ? <Tag tone={r.decision === "accepted" ? "neutral" : "caution"} icon={r.decision === "ambiguous" ? "alert" : undefined}>{DECISION_LABEL[r.decision]}</Tag> : <>{r.scope === "possibly_out_of_scope" && <Tag tone="caution">{SCOPE_LABEL[r.scope]}</Tag>}<Tag>{DELIVERY_LABEL[r.status]}</Tag></>}
                <RecordTag status={r.reviewStatus} />
              </div>
            </div>
            <p className="mb-3 text-sm text-muted">{r.date ? formatDate(r.date) : "No date stated"}{"acceptedBy" in r && r.acceptedBy ? `, ${r.acceptedBy}` : ""}</p>
            <Quote text={r.quote} verified={r.quoteVerified} source={r.documentId ? names.get(r.documentId) : null} href={`/projects/${projectId}/documents/${r.documentId}${r.sectionId ? `#${r.sectionId}` : ""}`} />
            <div className="mt-3 space-y-2 text-sm">
              {own.length === 0 && <p className="text-muted">Not linked to an obligation.</p>}
              {own.map((l) => (
                <div key={l.id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="inline-flex items-center gap-1.5"><Icon name="link" className="size-4 text-brand" /><span>Supports <strong className="font-semibold">{refs.get(l.obligationId)!.ref}</strong></span></span>
                  <Tag tone={l.status === "confirmed" ? "accent" : l.status === "suggested" ? "caution" : "neutral"}>{{ confirmed: "Link confirmed", suggested: "Suggested", rejected: "Link rejected" }[l.status]}</Tag>
                  {l.status !== "confirmed" && <ActionForm action={setLinkStatus} hidden={{ projectId, linkId: l.id, status: "confirmed" }} submit="Confirm link" size="sm" tone="secondary" label={`Confirm link from ${r.title} to ${refs.get(l.obligationId)!.ref}`} />}
                  {l.status !== "rejected" && <ActionForm action={setLinkStatus} hidden={{ projectId, linkId: l.id, status: "rejected" }} submit="Reject link" size="sm" tone="secondary" label={`Reject link from ${r.title} to ${refs.get(l.obligationId)!.ref}`} />}
                  {l.rationale && <span className="text-muted">{l.rationale}</span>}
                </div>
              ))}
            </div>
            <div className="mt-4 flex flex-wrap items-start gap-2">
              {r.reviewStatus !== "confirmed" && <ActionForm action={reviewEvidence} hidden={{ projectId, kind, evidenceId: r.id, status: "confirmed" }} submit="Confirm record" size="sm" label={`Confirm ${r.title}`} />}
              {r.reviewStatus !== "rejected" && <ActionForm action={reviewEvidence} hidden={{ projectId, kind, evidenceId: r.id, status: "rejected" }} submit="Reject" size="sm" tone="secondary" label={`Reject ${r.title}`} />}
            <Disclosure summary="Link or correct">
              <div className="space-y-6">
                <ActionForm action={linkEvidence} hidden={{ projectId, kind, evidenceId: r.id }} submit="Link" tone="secondary">
                  <Field label="Obligation this supports"><select className="field" name="obligationId" defaultValue=""><option value="">Choose an obligation</option>{obligations.map((o) => <option key={o.id} value={o.id}>{o.ref}: {o.description}</option>)}</select></Field>
                </ActionForm>
                <div className="border-t border-line pt-5"><EvidenceForm projectId={projectId} kind={kind} documents={documents} record={r} /></div>
              </div>
            </Disclosure></div>
          </article>
        );
      })}
      {documents.length > 0 && <div className="px-4 py-3 sm:px-6"><Disclosure summary={kind === "delivery" ? "Add delivery evidence" : "Add acceptance evidence"}><EvidenceForm projectId={projectId} kind={kind} documents={documents} /></Disclosure></div>}
    </>
  );
  return (
    <>
      <PageHeader title="Delivery and acceptance evidence" description="These records show whether a billing condition was met. Confirm that each says what it claims, and that it is linked to the right obligation.">
        {!obligations.length && <p className="mt-2 text-sm"><Link className="link" href={`/projects/${projectId}/obligations`}>Record obligations</Link> before linking evidence.</p>}
      </PageHeader>
      <StaleNotice projectId={projectId} />
      <Panel title="Customer acceptance" flush>{list("acceptance", listAcceptance(projectId))}</Panel>
      <Panel title="Delivery" flush>{list("delivery", listDelivery(projectId))}</Panel>
    </>
  );
}
