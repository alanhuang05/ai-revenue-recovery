import type { Metadata } from "next";
import Link from "next/link";
import { decideFinding } from "@/app/actions";
import { ActionForm } from "@/components/form";
import { Field, Money, Notice, Panel, Quote, ReviewTag, Tag } from "@/components/ui";
import { formatTimestamp } from "@/lib/dates";
import { FINDING_LABEL, REVIEW_LABEL } from "@/lib/labels";
import { availableActions, isMonetary, type ReviewAction } from "@/lib/review";
import { getFinding } from "@/server/services/findings";
import { getProject } from "@/server/services/projects";
import { orNotFound } from "../../load";

export const metadata: Metadata = { title: "Finding" };
const ACTION: Record<ReviewAction, [label: string, meaning: string]> = {
  confirm: ["Confirm", "The finding is correct"],
  dismiss: ["Dismiss", "The finding is wrong or does not apply"],
  defer: ["Defer", "Decide later"],
  resolve: ["Resolve", "It has been invoiced, settled or answered"],
  reopen: ["Reopen", "Return it to review"],
};
const ELIGIBILITY = { satisfied: "Billing condition met", not_established: "Billing condition not established", not_applicable: "Not applicable" };
const EVIDENCE = { confirmed: "Confirmed by a reviewer", unconfirmed: "Found, not yet confirmed by a reviewer", insufficient: "Insufficient" };
const Bullets = ({ items }: { items: string[] }) => <ul className="list-disc space-y-1.5 pl-5">{items.map((i) => <li key={i}>{i}</li>)}</ul>;

export default async function FindingPage({ params }: { params: Promise<{ projectId: string; findingId: string }> }) {
  const { projectId, findingId } = await params;
  const { finding, citations, reviews } = orNotFound(() => getFinding(projectId, findingId));
  const { currency } = getProject(projectId);
  const monetary = isMonetary(finding.type);
  const actions = finding.isCurrent ? availableActions(finding.reviewStatus, finding.type) : [];
  return (
    <>
      <p className="text-sm"><Link className="link" href={`/projects/${projectId}/findings`}>All findings</Link></p>
      <div>
        <div className="mb-1 flex flex-wrap items-center gap-2"><Tag>{FINDING_LABEL[finding.type]}</Tag><ReviewTag status={finding.reviewStatus} /></div>
        <h1 className="font-serif text-2xl font-medium">{finding.title}</h1>
        <p className="mt-2 max-w-3xl">{finding.summary}</p>
      </div>
      {!finding.isCurrent && <Notice tone="caution" title="No longer detected">The latest reconciliation does not find this discrepancy. It is kept for the record and is not counted.</Notice>}
      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr] lg:items-start">
        <div className="space-y-6">
          <Panel title="Calculation">
            {finding.type === "scope_exposure" ? <p>No approved price exists, so no amount is calculated.</p> : (
              <table className="w-full"><tbody>
                <tr><th scope="row" className="py-1 text-left font-normal">Expected invoiceable amount</th><td className="text-right"><Money minor={finding.expectedMinor} currency={currency} empty="Not established" /></td></tr>
                <tr><th scope="row" className="py-1 text-left font-normal">Less: amount invoiced, net of credits</th><td className="text-right"><Money minor={finding.invoicedMinor} currency={currency} empty="Not assessed" /></td></tr>
                <tr className="font-semibold text-navy"><th scope="row" className="border-t border-navy pt-2 text-left">{monetary ? "Difference" : "Amount at issue, not counted as missed billing"}</th><td className="border-t border-navy pt-2 text-right"><Money minor={finding.differenceMinor} currency={currency} empty="Not established" /></td></tr>
              </tbody></table>
            )}
            <dl className="mt-5 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 border-t border-line pt-4 text-sm">
              <dt className="text-muted">Billing eligibility</dt><dd>{ELIGIBILITY[finding.eligibility]}</dd>
              <dt className="text-muted">Evidence</dt><dd>{EVIDENCE[finding.evidenceStatus]}</dd>
            </dl>
          </Panel>
          <Panel title="Supporting documents" flush>
            {citations.map((c) => (
              <div key={c.id} className="border-b border-line px-4 py-4 last:border-0 sm:px-5">
                <p className="text-[13px] text-muted">{c.role}</p>
                <p className="mb-2 font-medium">{c.label}</p>
                <Quote text={c.quote} verified={c.quoteVerified} source={[c.filename, c.location].filter(Boolean).join(", ")} href={c.documentId ? `/projects/${projectId}/documents/${c.documentId}${c.sectionId ? `#${c.sectionId}` : ""}` : undefined} />
              </div>
            ))}
            {!citations.length && <p className="px-5 py-5 text-sm text-muted">The source documents have been removed.</p>}
          </Panel>
          <Panel title="How this was worked out"><ol className="list-decimal space-y-1.5 pl-5">{finding.logic.map((l) => <li key={l}>{l}</li>)}</ol></Panel>
          <Panel title="What could change this">
            {finding.missing.length > 0 && <><h3 className="mb-1 font-semibold">Missing information</h3><Bullets items={finding.missing} /></>}
            <h3 className={`mb-1 font-semibold ${finding.missing.length ? "mt-4" : ""}`}>Other explanations</h3><Bullets items={finding.alternatives} />
          </Panel>
        </div>
        <div className="space-y-6">
          <Panel title="Recommended next step"><p>{finding.recommendedAction}</p></Panel>
          {actions.length > 0 && (
            <Panel title="Your decision">
              <ActionForm key={finding.reviewStatus} action={decideFinding} hidden={{ projectId, findingId }} submit="Record decision">
                <fieldset><legend className="sr-only">Decision</legend>
                  {actions.map((a) => <label key={a} className="flex items-start gap-2 py-1.5"><input type="radio" name="decision" value={a} required className="mt-1.5" /><span><span className="font-medium">{ACTION[a][0]}</span> <span className="block text-sm text-muted">{ACTION[a][1]}</span></span></label>)}
                </fieldset>
                <Field className="mt-3" label="Note (optional)"><textarea className="field" name="note" rows={3} maxLength={2000} /></Field>
              </ActionForm>
            </Panel>
          )}
          <Panel title="Review history">
            {reviews.length === 0 ? <p className="text-sm text-muted">No decisions yet.</p> : (
              <ol className="space-y-4">{reviews.map((r) => (
                <li key={r.id} className="text-sm">
                  <p className="font-medium">{r.fromStatus === r.toStatus ? "No longer detected" : `${REVIEW_LABEL[r.fromStatus]} to ${REVIEW_LABEL[r.toStatus].toLowerCase()}`}</p>
                  {r.note && <p className="whitespace-pre-line">{r.note}</p>}
                  <p className="text-[13px] text-muted">{r.reviewer}, {formatTimestamp(r.createdAt, true)}</p>
                </li>
              ))}</ol>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}
