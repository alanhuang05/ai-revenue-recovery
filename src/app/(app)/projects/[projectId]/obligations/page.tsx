import type { Metadata } from "next";
import Link from "next/link";
import { reviewObligation, saveObligation, setExecution } from "@/app/actions";
import { ActionForm } from "@/components/form";
import { Disclosure, Empty, Field, Money, Notice, Options, PageHeader, Panel, Quote, RecordTag, Tag } from "@/components/ui";
import { formatDate } from "@/lib/dates";
import { CHANGE_LABEL, EXECUTION_LABEL, TRIGGER_LABEL } from "@/lib/labels";
import { SUPPORTED_CURRENCIES, toDecimalString } from "@/lib/money";
import { listObligations, listVersions, type ObligationRow } from "@/server/services/contracts";
import { getProject } from "@/server/services/projects";
import { StaleNotice } from "@/components/stale";
import { orNotFound } from "../load";

export const metadata: Metadata = { title: "Obligations" };
type Version = ReturnType<typeof listVersions>[number];

function ObligationForm({ projectId, version, currency, all, obligation }: { projectId: string; version: Version; currency: string; all: ObligationRow[]; obligation?: ObligationRow }) {
  const amendment = version.kind === "amendment";
  return (
    <ActionForm action={saveObligation} hidden={{ projectId, versionId: version.id, obligationId: obligation?.id ?? "" }} submit="Save and confirm" resetOnSuccess={!obligation}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Reference" hint="As used in the document, such as M3"><input className="field" name="ref" required defaultValue={obligation?.ref} /></Field>
        <Field label="Description" hint="What the customer is paying for"><input className="field" name="description" required defaultValue={obligation?.description} /></Field>
        <Field label="Amount"><input className="field num" name="amount" required inputMode="decimal" defaultValue={obligation?.amountMinor != null && obligation.currency ? toDecimalString(obligation.amountMinor, obligation.currency) : ""} /></Field>
        <Field label="Currency"><select className="field" name="currency" defaultValue={obligation?.currency ?? currency}>{SUPPORTED_CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
        <Field label="Becomes billable on"><select className="field" name="trigger" defaultValue={obligation?.trigger ?? "acceptance"}><Options labels={TRIGGER_LABEL} /></select></Field>
        <Field label="Due or target date"><input className="field" type="date" name="dueDate" defaultValue={obligation?.dueDate ?? ""} /></Field>
        <Field label="Billing condition"><input className="field" name="condition" defaultValue={obligation?.condition} /></Field>
        <Field label="Clause"><input className="field" name="clause" defaultValue={obligation?.clause ?? ""} /></Field>
        {amendment && (
          <>
            <Field label="Effect of this amendment" hint="For a changed amount, enter the increase or decrease"><select className="field" name="changeType" defaultValue={obligation?.amendment?.changeType ?? "adds"}><Options labels={CHANGE_LABEL} /></select></Field>
            <Field label="Earlier obligation it affects" hint="Needed when it replaces or changes one">
              <select className="field" name="targetObligationId" defaultValue={obligation?.amendment?.targetObligationId ?? ""}>
                <option value="">None</option>
                {all.filter((o) => o.id !== obligation?.id && o.versionId !== version.id).map((o) => <option key={o.id} value={o.id}>{o.ref}: {o.description}</option>)}
              </select>
            </Field>
          </>
        )}
        <Field className="sm:col-span-2" label="Exact quotation" hint="Copied from the document. It is checked against the source."><textarea className="field" name="quote" rows={3} defaultValue={obligation?.quote ?? ""} /></Field>
      </div>
    </ActionForm>
  );
}

export default async function Obligations({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const project = orNotFound(() => getProject(projectId));
  const versions = listVersions(projectId);
  const all = listObligations(projectId);
  const byId = new Map(all.map((o) => [o.id, o]));
  return (
    <>
      <PageHeader title="Contract obligations" description="Check each amount and condition against the source, then confirm whether each document was executed. Only confirmed terms from executed documents can produce a missed-billing finding." />
      <StaleNotice projectId={projectId} />
      {versions.length === 0 && <Panel><Empty title="No contract documents yet"><Link className="link" href={`/projects/${projectId}/documents`}>Upload a contract or amendment</Link> to begin.</Empty></Panel>}
      {all.length > 3 && (
        <Panel title="At a glance" description="Choose a reference to go to its terms and source." flush>
          <div className="overflow-x-auto">
            <table className="table sm:min-w-[620px]">
              <thead><tr><th>Reference</th><th>Description</th><th className="hidden sm:table-cell">Billable on</th><th className="hidden sm:table-cell">Terms</th><th className="right">Amount</th></tr></thead>
              <tbody>{all.map((o) => (
                <tr key={o.id} className={o.reviewStatus === "rejected" ? "text-muted" : ""}>
                  <td className="whitespace-nowrap"><a className="link" href={`#${o.id}`}>{o.ref}</a></td><td>{o.description}</td><td className="hidden sm:table-cell">{TRIGGER_LABEL[o.trigger]}</td><td className="hidden sm:table-cell"><RecordTag status={o.reviewStatus} /></td>
                  <td className="right">{o.amendment?.changeType === "modifies" && (o.amountMinor ?? 0) > 0 && "+"}<Money minor={o.amountMinor} currency={o.currency ?? project.currency} empty="Unknown" /></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </Panel>
      )}
      {versions.map((version) => {
        const obligations = all.filter((o) => o.versionId === version.id);
        return (
          <Panel key={version.id} title={version.label} description={`${version.kind === "original" ? "Original agreement" : "Amendment"}. ${version.filename ?? ""}`}
            actions={<Tag icon={version.executionStatus === "executed" ? "check" : undefined} tone={version.executionStatus === "executed" ? "accent" : version.executionStatus === "unknown" ? "caution" : "neutral"}>{version.executionStatus === "unknown" ? "Execution not confirmed" : EXECUTION_LABEL[version.executionStatus]}</Tag>} flush>
            <div className="border-b border-line bg-canvas/60 px-4 py-4 text-sm sm:px-6">
              {version.executionStatus === "unknown" && (
                <div className="mb-3"><Notice tone="caution" title="Confirm whether this document was executed">It has no financial effect until you do. A signature block alone does not show that it was signed.</Notice></div>
              )}
              {version.executionObservation && <p><span className="text-muted">Seen in the document:</span> {version.executionObservation}</p>}
              {version.executionSetBy && <p><span className="text-muted">Set by {version.executionSetBy}:</span> {version.executionNote ?? EXECUTION_LABEL[version.executionStatus]}</p>}
              <div className="mt-2">
                <Disclosure summary="Set execution status">
                  <ActionForm action={setExecution} hidden={{ projectId, versionId: version.id }} submit="Save status">
                    <div className="grid gap-4 sm:grid-cols-3">
                      <Field label="Status"><select className="field" name="status" defaultValue={version.executionStatus}><Options labels={EXECUTION_LABEL} /></select></Field>
                      <Field label="Effective date"><input className="field" type="date" name="effectiveDate" defaultValue={version.effectiveDate ?? ""} /></Field>
                      <Field label="How you confirmed it"><input className="field" name="note" defaultValue={version.executionNote ?? ""} /></Field>
                    </div>
                  </ActionForm>
                </Disclosure>
              </div>
            </div>
            {obligations.map((o) => {
              const target = o.amendment?.targetObligationId ? byId.get(o.amendment.targetObligationId) : undefined;
              return (
                <article key={o.id} id={o.id} aria-label={`Obligation ${o.ref}`} className={`scroll-mt-32 border-b border-line px-4 py-5 sm:px-6 lg:scroll-mt-4 ${o.reviewStatus === "rejected" ? "bg-canvas" : ""}`}>
                  <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                    <h3 className="text-base font-semibold"><span className="mr-2 font-mono text-[13px] font-medium text-brand-hover">{o.ref}<span className="sr-only">:</span></span>{o.description}</h3>
                    <div className="flex items-center gap-3">
                      <RecordTag status={o.reviewStatus} />
                      <span className="text-lg font-semibold tracking-[-0.02em]">{o.amendment?.changeType === "modifies" && (o.amountMinor ?? 0) > 0 && "+"}<Money minor={o.amountMinor} currency={o.currency ?? project.currency} empty="Amount unknown" /></span>
                    </div>
                  </div>
                  <div className="mt-3 grid gap-5 md:grid-cols-[1fr_1.4fr]">
                    <dl className="grid grid-cols-[auto_1fr] content-start gap-x-4 gap-y-1 text-sm">
                      <dt className="text-muted">Billable on</dt><dd>{TRIGGER_LABEL[o.trigger]}{o.condition && `. ${o.condition}`}</dd>
                      <dt className="text-muted">Target date</dt><dd>{formatDate(o.dueDate)}</dd>
                      {o.amendment && <><dt className="text-muted">Effect</dt><dd>{CHANGE_LABEL[o.amendment.changeType]}{target ? `: ${target.ref}` : ""}</dd></>}
                      <dt className="text-muted">Recorded by</dt><dd>{o.edited ? "Extraction, corrected by operator" : { llm: "Model extraction", fixture: "Demo fixture", rule: "Rule", manual: "Operator" }[o.source]}</dd>
                    </dl>
                    <Quote text={o.quote} verified={o.quoteVerified} source={[version.filename, o.clause && `clause ${o.clause}`].filter(Boolean).join(", ")} href={`/projects/${projectId}/documents/${o.documentId}${o.sectionId ? `#${o.sectionId}` : ""}`} />
                  </div>
                  {o.reviewNotes && <div className="mt-4"><Notice tone="caution">{o.reviewNotes}</Notice></div>}
                  <div className="mt-4 flex flex-wrap items-start gap-2">
                    {o.reviewStatus !== "confirmed" && <ActionForm action={reviewObligation} hidden={{ projectId, obligationId: o.id, status: "confirmed" }} submit="Confirm terms" size="sm" label={`Confirm terms of ${o.ref}`} />}
                    {o.reviewStatus !== "rejected" && <ActionForm action={reviewObligation} hidden={{ projectId, obligationId: o.id, status: "rejected" }} submit="Reject" size="sm" tone="secondary" label={`Reject ${o.ref}`} />}
                  <Disclosure summary={`Correct ${o.ref}`}><ObligationForm projectId={projectId} version={version} currency={project.currency} all={all} obligation={o} /></Disclosure></div>
                </article>
              );
            })}
            <div className="px-4 py-3 sm:px-6">
              {obligations.length === 0 && <p className="mb-2 text-sm text-muted">No obligations recorded from this document.</p>}
              <Disclosure summary="Add an obligation"><ObligationForm projectId={projectId} version={version} currency={project.currency} all={all} /></Disclosure>
            </div>
          </Panel>
        );
      })}
    </>
  );
}
