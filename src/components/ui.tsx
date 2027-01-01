import Link from "next/link";
import { formatMoney } from "@/lib/money";
import type { Position, PositionState, ReconcileSummary } from "@/lib/reconcile";
import { FINDING_LABEL, REVIEW_LABEL } from "@/lib/labels";
import type { FindingType, RecordReview, ReviewStatus } from "@/lib/types";
import { Icon, type IconName } from "./icons";

export function Money({ minor, currency, empty = "Not priced", className = "" }: { minor: number | null | undefined; currency: string; empty?: string; className?: string }) {
  return <span className={`num ${className}`}>{minor === null || minor === undefined ? empty : formatMoney(minor, currency)}</span>;
}

/* ---------- Status ---------- */

/** Amber: an open question. Teal: a person's decision. Blue: evidence gap. Green: a completed check, never money collected. */
export type Tone = "neutral" | "caution" | "accent" | "info" | "positive" | "danger";
const TONES: Record<Tone, string> = {
  neutral: "bg-neutral-tint text-ink", caution: "bg-caution-tint text-caution", accent: "bg-tint text-brand-hover",
  info: "bg-info-tint text-info", positive: "bg-positive-tint text-positive", danger: "bg-danger-tint text-danger",
};
export function Tag({ tone = "neutral", icon, children }: { tone?: Tone; icon?: IconName; children: React.ReactNode }) {
  return <span className={`tag inline-flex items-center gap-1 rounded-[5px] px-2 py-0.5 text-[13px] leading-5 font-medium whitespace-nowrap ${TONES[tone]}`}>{icon && <Icon name={icon} className="size-3.5" />}{children}</span>;
}
export function ReviewTag({ status }: { status: ReviewStatus }) {
  const tone: Tone = status === "needs_review" ? "caution" : status === "confirmed" ? "accent" : "neutral";
  return <Tag tone={tone} icon={status === "confirmed" || status === "resolved" ? "check" : undefined}>{REVIEW_LABEL[status]}</Tag>;
}
export function FindingTag({ type }: { type: FindingType }) {
  return <Tag tone={type === "insufficient_evidence" ? "info" : "neutral"}>{FINDING_LABEL[type]}</Tag>;
}
export function RecordTag({ status }: { status: RecordReview }) {
  return status === "needs_review" ? <Tag tone="caution">Needs review</Tag> : status === "confirmed" ? <Tag tone="accent" icon="check">Confirmed</Tag> : <Tag>Rejected</Tag>;
}

/* ---------- Structure ---------- */

export function PageHeader({ title, description, actions, children }: { title: React.ReactNode; description?: React.ReactNode; actions?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
      <div className="min-w-0">
        <h1 className="page-title break-words">{title}</h1>
        {description && <p className="mt-1.5 max-w-2xl text-muted">{description}</p>}
        {children}
      </div>
      {actions && <div className="flex flex-wrap items-start gap-2">{actions}</div>}
    </div>
  );
}

export function Panel({ title, description, actions, children, flush = false, id, className = "" }: {
  title?: string; description?: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode; flush?: boolean; id?: string; className?: string;
}) {
  return (
    <section id={id} className={`overflow-clip rounded-panel border border-line bg-panel ${className}`} aria-label={title}>
      {title && (
        <div className={`flex flex-wrap items-start justify-between gap-3 px-4 pt-4 sm:px-6 sm:pt-5 ${flush ? "border-b border-line pb-4" : ""}`}>
          <div className="max-w-2xl">
            <h2 className="text-base font-semibold tracking-[-0.01em]">{title}</h2>
            {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
          </div>
          {actions}
        </div>
      )}
      <div className={flush ? "" : `px-4 pb-5 sm:px-6 sm:pb-6 ${title ? "pt-4" : "pt-5 sm:pt-6"}`}>{children}</div>
    </section>
  );
}

const NOTICE: Record<Tone, [string, string, IconName]> = {
  neutral: ["border-line bg-white", "text-muted", "info"], accent: ["border-[#a9dbdf] bg-tint", "text-brand-hover", "info"],
  info: ["border-[#c6d3e4] bg-info-tint", "text-info", "info"], caution: ["border-caution-line bg-caution-tint", "text-caution", "alert"],
  positive: ["border-[#a8d3bd] bg-positive-tint", "text-positive", "check"], danger: ["border-danger-line bg-danger-tint", "text-danger", "alert"],
};
export function Notice({ tone = "neutral", title, children }: { tone?: Tone; title?: string; children: React.ReactNode }) {
  const [box, ink, icon] = NOTICE[tone];
  return (
    <div className={`flex gap-3 rounded-panel border px-4 py-3.5 text-sm ${box}`}>
      <Icon name={icon} className={`mt-px size-4.5 ${ink}`} />
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold text-ink">{title}</p>}
        <div>{children}</div>
      </div>
    </div>
  );
}

export function Empty({ title, icon = "documents", children }: { title: string; icon?: IconName; children?: React.ReactNode }) {
  return (
    <div className="px-5 py-12 text-center">
      <span className="mx-auto mb-3 flex size-10 items-center justify-center rounded-control bg-tint text-brand"><Icon name={icon} className="size-5" /></span>
      <p className="font-semibold text-ink">{title}</p>
      {children && <div className="mx-auto mt-1 max-w-md text-sm text-muted">{children}</div>}
    </div>
  );
}

export function BackLink({ href, children }: { href: string; children: React.ReactNode }) {
  return <p className="no-print text-sm"><Link className="inline-flex min-h-8 items-center gap-1 font-medium text-muted transition-colors duration-150 hover:text-brand" href={href}><Icon name="chevron" className="size-4 rotate-180" />{children}</Link></p>;
}

export function Disclosure({ summary, children }: { summary: string; children: React.ReactNode }) {
  return (
    <details className="group min-w-0 open:w-full">
      <summary className="inline-flex min-h-9 items-center gap-1.5 rounded-control text-sm font-medium text-brand transition-colors duration-150 hover:text-brand-hover">
        <Icon name="chevron" className="size-4 transition-transform duration-200 group-open:rotate-90" />{summary}
      </summary>
      <div className="mt-2 animate-rise rounded-control border border-line bg-canvas p-4 sm:p-5">{children}</div>
    </details>
  );
}

/* ---------- Forms ---------- */

export function Field({ label, hint, children, className = "" }: { label: string; hint?: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={`block text-sm font-medium text-ink ${className}`}>
      {label}
      {hint && <span className="block text-[13px] font-normal text-muted">{hint}</span>}
      {children}
    </label>
  );
}

export function Options({ labels, values }: { labels: Record<string, string>; values?: readonly string[] }) {
  return (values ?? Object.keys(labels)).map((value) => <option key={value} value={value}>{labels[value]}</option>);
}

/* ---------- Evidence ---------- */

/** A quotation and where it came from. An unverified quotation never looks like a verified one. */
export function Quote({ text, verified, source, href, mono = false }: { text: string | null; verified: boolean; source?: string | null; href?: string; mono?: boolean }) {
  const failed = text && !verified;
  return (
    <figure className={`rounded-control border px-4 py-3 ${failed ? "border-dashed border-danger bg-danger-tint/50" : "border-line bg-canvas"}`}>
      {text ? <blockquote className={`whitespace-pre-line ${mono ? "font-mono text-[13px] break-words" : "text-sm"}`}>“{text}”</blockquote> : <p className="text-sm text-muted">No quotation recorded.</p>}
      <figcaption className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted">
        {source && (href ? <Link className="link inline-flex items-center gap-1 break-all" href={href}>{source}</Link> : <span className="break-all">{source}</span>)}
        {text && (verified ? <span className="inline-flex items-center gap-1 text-positive"><Icon name="check" className="size-3.5" />Matches the source</span>
          : <span className="inline-flex items-center gap-1 font-medium text-danger"><Icon name="alert" className="size-3.5" />Not found in the source</span>)}
      </figcaption>
    </figure>
  );
}

/* ---------- Money ---------- */

const PARTS = [
  ["Invoiced against the contract", "allocatedMinor", "bg-fill-billed"],
  ["Potentially missed billing", "discrepancyMinor", "bg-fill-missed"],
  ["Needs more evidence", "needsEvidenceMinor", "bg-fill-evidence"],
  ["Not yet invoiceable", "notYetInvoiceableMinor", "bg-fill-pending"],
] as const;

/** How contracted value divides. Widths are for display only. Every amount shown comes from the reconciliation. */
export function CompositionBar({ summary, className = "h-3" }: { summary: ReconcileSummary; className?: string }) {
  if (!PARTS.some(([, key]) => summary[key] > 0)) return null;
  return (
    <div aria-hidden="true" className={`flex gap-0.5 overflow-hidden rounded-[4px] ${className}`}>
      {PARTS.map(([label, key, fill]) => summary[key] > 0 && <span key={key} title={label} className={`min-w-1 ${fill}`} style={{ flexGrow: summary[key], flexBasis: 0 }} />)}
    </div>
  );
}

/** Contracted value less each category, laid out as a balanced statement. */
export function Statement({ summary, currency, caption }: { summary: ReconcileSummary; currency: string; caption: string }) {
  return (
    <div>
      <CompositionBar summary={summary} className="mb-4 h-3" />
      <table className="statement w-full text-[15px]">
        <caption className="sr-only">{caption}</caption>
        <tbody>
          {PARTS.map(([label, key, fill]) => (
            <tr key={label} className={key === "discrepancyMinor" ? "font-semibold text-caution" : "font-normal"}>
              <th scope="row" className="relative py-1.5 pr-4 pl-5 text-left [font-weight:inherit]"><span aria-hidden="true" className={`absolute top-[0.9rem] left-0 size-2.5 rounded-[3px] ${fill}`} />{label}</th>
              <td className="num py-1.5 text-right">{formatMoney(summary[key], currency)}</td>
            </tr>
          ))}
          {summary.overbilledMinor > 0 && <tr><th scope="row" className="py-1.5 pr-4 pl-5 text-left font-normal">Less: invoiced above the contract</th><td className="num py-1.5 text-right">{formatMoney(-summary.overbilledMinor, currency)}</td></tr>}
          <tr className="font-semibold text-ink">
            <th scope="row" className="border-t border-ink/70 pt-2.5 pr-4 text-left">Total contracted value</th>
            <td className="num border-t border-ink/70 pt-2.5 text-right">{formatMoney(summary.contractedMinor, currency)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

export function Figure({ label, minor, currency, note, tone = "ink", size = "md" }: { label: string; minor: number; currency: string; note?: string; tone?: "ink" | "caution" | "accent"; size?: "md" | "lg" }) {
  const color = { ink: "text-ink", caution: "text-caution", accent: "text-brand-hover" }[tone];
  return (
    <div className="min-w-0">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className={`num mt-1 font-semibold tracking-[-0.03em] ${size === "lg" ? "text-4xl leading-none sm:text-[2.75rem]" : "text-[1.625rem] leading-8"} ${color}`}>{formatMoney(minor, currency)}</dd>
      {note && <dd className="mt-1 text-[13px] text-muted">{note}</dd>}
    </div>
  );
}

/** Potential, confirmed and resolved are always shown apart. Nothing here is money received. */
export function ReviewTotals({ potential, confirmed, resolved, currency }: { potential: number; confirmed: number; resolved: number; currency: string }) {
  return (
    <div className="@container"><dl className="grid grid-cols-2 gap-x-6 gap-y-6 @2xl:grid-cols-[1.35fr_1fr_1fr] @2xl:items-end">
      <div className="col-span-2 @2xl:col-span-1"><Figure label="Potential" tone="caution" size="lg" minor={potential} currency={currency} note="Awaiting a decision" /></div>
      <Figure label="Confirmed" tone="accent" minor={confirmed} currency={currency} note="Confirmed by a reviewer, not yet resolved" />
      <Figure label="Resolved" minor={resolved} currency={currency} note="Invoiced or otherwise settled" />
    </dl></div>
  );
}

const POSITION: Record<PositionState, [string, Tone]> = {
  billed: ["Invoiced in full", "neutral"], overbilled: ["Over-invoiced", "danger"], discrepancy: ["Discrepancy", "caution"],
  needs_evidence: ["Needs evidence", "info"], not_yet_invoiceable: ["Not yet invoiceable", "neutral"],
};
/** Every obligation with what was agreed, what was invoiced and what is left. */
export function PositionTable({ positions, currency }: { positions: Position[]; currency: string }) {
  return (
    <>
    <ul className="sm:hidden print:hidden">
      {positions.map((p) => (
        <li key={p.obligationId} className="border-b border-line px-4 py-3.5 last:border-0">
          <div className="flex items-start justify-between gap-3"><span className="text-sm font-medium">{p.ref}: {p.description}</span><Tag tone={POSITION[p.state][1]}>{POSITION[p.state][0]}</Tag></div>
          <dl className="mt-2 grid grid-cols-3 gap-2 text-sm">
            {([["Contracted", p.expectedMinor], ["Invoiced", p.invoicedMinor], ["Remaining", p.remainingMinor]] as const).map(([label, minor]) => <div key={label}><dt className="text-[13px] text-muted">{label}</dt><dd><Money minor={minor} currency={currency} empty="Unknown" className={label === "Remaining" && p.state === "discrepancy" ? "font-semibold text-caution" : ""} /></dd></div>)}
          </dl>
        </li>
      ))}
    </ul>
    <div className="hidden overflow-x-auto sm:block print:block">
      <table className="table min-w-[680px]">
        <thead><tr><th>Obligation</th><th>Position</th><th className="right">Contracted</th><th className="right">Invoiced</th><th className="right">Remaining</th></tr></thead>
        <tbody>
          {positions.map((p) => {
            const [label, tone] = POSITION[p.state];
            return (
              <tr key={p.obligationId}>
                <td>{p.ref}: {p.description}</td>
                <td><Tag tone={tone}>{label}</Tag></td>
                <td className="right"><Money minor={p.expectedMinor} currency={currency} empty="Unknown" /></td>
                <td className="right"><Money minor={p.invoicedMinor} currency={currency} /></td>
                <td className="right"><Money minor={p.remainingMinor} currency={currency} empty="Unknown" className={p.state === "discrepancy" ? "font-semibold text-caution" : p.remainingMinor === 0 ? "text-muted" : ""} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
    </>
  );
}
