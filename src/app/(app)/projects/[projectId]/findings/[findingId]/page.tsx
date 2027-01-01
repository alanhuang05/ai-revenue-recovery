import type { Metadata } from "next";
import { decideFinding } from "@/app/actions";
import { ActionForm } from "@/components/form";
import { Icon, type IconName } from "@/components/icons";
import { StaleNotice } from "@/components/stale";
import { BackLink, Field, FindingTag, Money, Notice, Panel, Quote, ReviewTag } from "@/components/ui";
import { withCurrentName } from "@/lib/brand";
import { formatTimestamp } from "@/lib/dates";
import { REVIEW_LABEL } from "@/lib/labels";
import { availableActions, isMonetary, type ReviewAction } from "@/lib/review";
import { getFinding, reviewToken } from "@/server/services/findings";
import { getProject, reconciliationState } from "@/server/services/projects";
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

function Step({ icon, title, children, last = false }: { icon: IconName; title: string; children: React.ReactNode; last?: boolean }) {
  return (
    <li className="relative flex gap-4 pb-7 last:pb-0">
      {!last && <span aria-hidden="true" className="absolute top-9 bottom-0 left-4 w-px bg-brand/30" />}
      <span className={`relative flex size-8 shrink-0 items-center justify-center rounded-control ${last ? "bg-caution-tint text-caution" : "bg-tint text-brand-hover"}`}><Icon name={icon} className="size-4" /></span>
      <div className="min-w-0 flex-1 pt-1"><h3 className="font-semibold">{title}</h3>{children}</div>
    </li>
  );
}

export default async function FindingPage({ params }: { params: Promise<{ projectId: string; findingId: string }> }) {
  const { projectId, findingId } = await params;
  const { finding, citations, reviews } = orNotFound(() => getFinding(projectId, findingId));
  const { currency } = getProject(projectId);
  const monetary = isMonetary(finding.type);
  const { stale } = reconciliationState(projectId);
  const reopened = reviews[0]?.action === "reopened" ? reviews[0] : undefined;
  const actions = finding.isCurrent && !stale ? availableActions(finding.reviewStatus, finding.type) : [];
  const terms = citations.filter((c) => !/^(Delivery|Acceptance) evidence$|^Invoice line$/.test(c.role));
  const evidence = citations.filter((c) => /^(Delivery|Acceptance) evidence$/.test(c.role));
  const invoiced = citations.filter((c) => c.role === "Invoice line");
  const scope = finding.type === "scope_exposure";
  const sources = (items: typeof citations, mono = false) => items.map((c) => (
    <div key={c.id} className="mt-4 first:mt-3">
      <p className="mb-1.5 text-sm"><span className="font-medium">{c.label}</span> <span className="text-muted">({c.role.toLowerCase()})</span></p>
      <Quote mono={mono} text={c.quote} verified={c.quoteVerified} source={[c.filename, c.location].filter(Boolean).join(", ")} href={c.documentId ? `/projects/${projectId}/documents/${c.documentId}${c.sectionId ? `#${c.sectionId}` : ""}` : undefined} />
    </div>
  ));
  return (
    <>
      <BackLink href={`/projects/${projectId}/findings`}>All findings</BackLink>
      <div>
        <div className="mb-3 flex flex-wrap items-center gap-2"><ReviewTag status={finding.reviewStatus} /><FindingTag type={finding.type} /></div>
        <h1 className="page-title max-w-3xl">{finding.title}</h1>
        <p className="mt-2 max-w-3xl text-muted">{finding.summary}</p>
      </div>
      <StaleNotice projectId={projectId} returnTo={findingId} />
      {reopened && !stale && <Notice tone="caution" title={`This finding was ${REVIEW_LABEL[reopened.fromStatus].toLowerCase()} and needs another look`}>{withCurrentName(reopened.note ?? "")}</Notice>}
      {!finding.isCurrent && <Notice tone="caution" title="No longer detected">The latest reconciliation does not find this discrepancy. It is kept for the record and is not counted.</Notice>}

      <section aria-label="Calculation" className="rounded-panel border border-line bg-white px-4 py-5 sm:px-6 sm:py-6">
        {scope ? <p>No approved price exists, so no amount is calculated.</p> : (
          <dl className="grid gap-x-5 gap-y-4 sm:grid-cols-[1fr_auto_1fr_auto_1.5fr] sm:items-end">
            <div><dt className="text-sm text-muted">Expected invoiceable amount</dt><dd className="mt-1 text-xl font-semibold tracking-[-0.02em] sm:text-2xl"><Money minor={finding.expectedMinor} currency={currency} empty="Not established" /></dd></div>
            <div aria-hidden="true" className="hidden pb-0.5 text-2xl text-muted sm:block">−</div>
            <div><dt className="text-sm text-muted">Invoiced, net of credits</dt><dd className="mt-1 text-xl font-semibold tracking-[-0.02em] sm:text-2xl"><Money minor={finding.invoicedMinor} currency={currency} empty="Not assessed" /></dd></div>
            <div aria-hidden="true" className="hidden pb-0.5 text-2xl text-muted sm:block">=</div>
            <div className="border-t border-line pt-4 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-6">
              <dt className="text-sm text-muted">{monetary ? "Difference" : "Amount at issue, not counted as missed billing"}</dt>
              <dd className={`mt-1 font-semibold tracking-[-0.03em] ${monetary ? "text-4xl leading-none text-caution" : "text-2xl text-info"}`}><Money minor={finding.differenceMinor} currency={currency} empty="Not established" /></dd>
            </div>
          </dl>
        )}
        <dl className="mt-5 flex flex-wrap gap-x-8 gap-y-2 border-t border-line pt-4 text-sm">
          <div className="flex gap-2"><dt className="text-muted">Billing eligibility</dt><dd className="font-medium">{ELIGIBILITY[finding.eligibility]}</dd></div>
          <div className="flex gap-2"><dt className="text-muted">Evidence</dt><dd className="font-medium">{EVIDENCE[finding.evidenceStatus]}</dd></div>
        </dl>
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] lg:items-start">
        <div className="space-y-6">
          <Panel title="From contract to invoice" description="The records behind this finding, in the order they were compared.">
            {!citations.length ? <p className="text-sm text-muted">The source documents have been removed.</p> : (
              <ol>
                <Step icon="obligations" title="Contractual obligation">{terms.length ? sources(terms) : <p className="mt-1 text-sm text-muted">{scope ? "No agreed term or approved change order covers this work." : "No contract term is cited."}</p>}</Step>
                <Step icon="evidence" title="Delivery and acceptance">{evidence.length ? sources(evidence) : <p className="mt-1 text-sm text-muted">No delivery or acceptance evidence is cited.</p>}</Step>
                {!scope && <Step icon="invoices" title="Invoice reconciliation">
                  {invoiced.length ? sources(invoiced, true) : <p className="mt-3 rounded-control border border-dashed border-control px-4 py-3 text-sm">No issued invoice line is matched to this obligation.</p>}
                </Step>}
                <Step icon="findings" title={scope ? "Result" : monetary ? "Calculated difference" : "Amount at issue"} last>
                  <p className="mt-1">{scope ? "No amount is calculated, because no price was approved." : <><Money minor={finding.expectedMinor} currency={currency} empty="Not established" /> expected, less <Money minor={finding.invoicedMinor} currency={currency} empty="an unassessed amount" /> invoiced, leaves <strong className="font-semibold"><Money minor={finding.differenceMinor} currency={currency} empty="an amount not established" /></strong>{monetary ? "." : ", which is not counted."}</>}</p>
                </Step>
              </ol>
            )}
          </Panel>
          <Panel title="How this was worked out" description="Each step is fixed calculation logic. No model is involved."><ol className="list-decimal space-y-2 pl-5 marker:text-muted">{finding.logic.map((l) => <li key={l} className="pl-1">{l}</li>)}</ol></Panel>
          <Panel title="What could change this">
            {finding.missing.length > 0 && <><h3 className="mb-1.5 font-semibold">Missing information</h3><Bullets items={finding.missing} /></>}
            <h3 className={`mb-1.5 font-semibold ${finding.missing.length ? "mt-5" : ""}`}>Other explanations</h3><Bullets items={finding.alternatives} />
          </Panel>
        </div>
        <div className="space-y-6 lg:sticky lg:top-6">
          <Panel title="Recommended next step"><p>{finding.recommendedAction}</p></Panel>
          {finding.isCurrent && stale && <Panel title="Your decision"><p className="text-sm">Decisions are closed until the reconciliation has been run again.</p></Panel>}
          {actions.length > 0 && (
            <Panel title="Your decision" description="Only a person can confirm an amount.">
              <ActionForm key={reviewToken(finding)} action={decideFinding} hidden={{ projectId, findingId, seen: reviewToken(finding) }} submit="Record decision">
                <fieldset className="space-y-2"><legend className="sr-only">Decision</legend>
                  {actions.map((a) => <label key={a} className="flex items-start gap-3 rounded-control border border-line px-3.5 py-2.5 transition-colors duration-150 hover:bg-hover has-checked:border-brand has-checked:bg-hover"><input type="radio" name="decision" value={a} required className="mt-1" /><span><span className="font-medium">{ACTION[a][0]}</span> <span className="block text-sm text-muted">{ACTION[a][1]}</span></span></label>)}
                </fieldset>
                <Field className="mt-4" label="Note (optional)"><textarea className="field" name="note" rows={3} maxLength={2000} /></Field>
              </ActionForm>
            </Panel>
          )}
          <Panel title="Review history">
            {reviews.length === 0 ? <p className="text-sm text-muted">No decisions yet.</p> : (
              <ol className="space-y-4">{reviews.map((r) => (
                <li key={r.id} className="border-l-2 border-line pl-3.5 text-sm">
                  <p className="font-medium">{r.fromStatus === r.toStatus ? "No longer detected" : `${REVIEW_LABEL[r.fromStatus]} to ${REVIEW_LABEL[r.toStatus].toLowerCase()}`}</p>
                  {r.note && <p className="whitespace-pre-line">{r.note}</p>}
                  <p className="text-[13px] text-muted">{withCurrentName(r.reviewer)}, {formatTimestamp(r.createdAt, true)}</p>
                </li>
              ))}</ol>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}
