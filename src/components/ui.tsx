import Link from "next/link";
import { formatMoney } from "@/lib/money";
import type { ReconcileSummary } from "@/lib/reconcile";
import { REVIEW_LABEL } from "@/lib/labels";
import type { RecordReview, ReviewStatus } from "@/lib/types";

export function Money({ minor, currency, empty = "Not priced", className = "" }: { minor: number | null | undefined; currency: string; empty?: string; className?: string }) {
  return <span className={`num ${className}`}>{minor === null || minor === undefined ? empty : formatMoney(minor, currency)}</span>;
}

export type Tone = "neutral" | "caution" | "positive" | "danger";
const TONES: Record<Tone, string> = {
  neutral: "bg-[#e9ecf1] text-[#3b4557]", caution: "bg-caution-tint text-caution",
  positive: "bg-positive-tint text-positive", danger: "bg-danger-tint text-danger",
};
export function Tag({ tone = "neutral", children }: { tone?: Tone; children: React.ReactNode }) {
  return <span className={`inline-block rounded-sm px-1.5 py-0.5 text-[13px] font-medium whitespace-nowrap ${TONES[tone]}`}>{children}</span>;
}
export function ReviewTag({ status }: { status: ReviewStatus }) {
  const tone: Tone = status === "needs_review" ? "caution" : status === "confirmed" || status === "resolved" ? "positive" : "neutral";
  return <Tag tone={tone}>{REVIEW_LABEL[status]}</Tag>;
}
export function RecordTag({ status }: { status: RecordReview }) {
  return <Tag tone={status === "needs_review" ? "caution" : status === "confirmed" ? "positive" : "neutral"}>{status === "needs_review" ? "Needs review" : status === "confirmed" ? "Confirmed" : "Rejected"}</Tag>;
}

export function Panel({ title, description, actions, children, flush = false, id }: {
  title?: string; description?: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode; flush?: boolean; id?: string;
}) {
  return (
    <section id={id} className="rounded border border-line bg-panel" aria-label={title}>
      {title && (
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
          <div className="max-w-2xl">
            <h2 className="text-base font-semibold">{title}</h2>
            {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
          </div>
          {actions}
        </div>
      )}
      <div className={flush ? "" : "px-4 py-4 sm:px-5"}>{children}</div>
    </section>
  );
}

export function Notice({ tone = "neutral", title, children }: { tone?: Tone; title?: string; children: React.ReactNode }) {
  const border = { neutral: "border-line bg-white", caution: "border-[#dcb871] bg-caution-tint", positive: "border-[#9ccbb3] bg-positive-tint", danger: "border-[#dfa09c] bg-danger-tint" }[tone];
  return (
    <div className={`rounded border px-4 py-3 text-sm ${border}`}>
      {title && <p className="font-semibold text-navy">{title}</p>}
      <div>{children}</div>
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="px-5 py-10 text-center">
      <p className="font-semibold text-navy">{title}</p>
      {children && <div className="mx-auto mt-1 max-w-md text-sm text-muted">{children}</div>}
    </div>
  );
}

export function Field({ label, hint, children, className = "" }: { label: string; hint?: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={`block text-sm font-medium text-navy ${className}`}>
      {label}
      {hint && <span className="block text-[13px] font-normal text-muted">{hint}</span>}
      {children}
    </label>
  );
}

export function Options({ labels, values }: { labels: Record<string, string>; values?: readonly string[] }) {
  return (values ?? Object.keys(labels)).map((value) => <option key={value} value={value}>{labels[value]}</option>);
}

export function Quote({ text, verified, source, href }: { text: string | null; verified: boolean; source?: string | null; href?: string }) {
  return (
    <figure className="border-l-2 border-[#9aa5b8] pl-3">
      {text ? <blockquote className="text-sm whitespace-pre-line">“{text}”</blockquote> : <p className="text-sm text-muted">No quotation recorded.</p>}
      <figcaption className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted">
        {source && (href ? <Link className="link" href={href}>{source}</Link> : <span>{source}</span>)}
        {text && (verified ? <span className="text-positive">Matches the source</span> : <span className="font-medium text-danger">Not found in the source</span>)}
      </figcaption>
    </figure>
  );
}

/** Contracted value less each category, laid out as a balanced statement. */
export function Statement({ summary, currency, caption }: { summary: ReconcileSummary; currency: string; caption: string }) {
  const rows: [string, number, string][] = [
    ["Invoiced against the contract", summary.allocatedMinor, ""],
    ["Potentially missed billing", summary.discrepancyMinor, "text-caution"],
    ["Needs more evidence", summary.needsEvidenceMinor, ""],
    ["Not yet invoiceable", summary.notYetInvoiceableMinor, ""],
  ];
  if (summary.overbilledMinor) rows.push(["Less: invoiced above the contract", -summary.overbilledMinor, ""]);
  return (
    <table className="w-full text-[15px]">
      <caption className="sr-only">{caption}</caption>
      <tbody>
        {rows.map(([label, minor, style]) => (
          <tr key={label} className={style ? `font-semibold ${style}` : "font-normal"}>
            <th scope="row" className="py-1.5 pr-4 text-left [font-weight:inherit]">{label}</th>
            <td className="num py-1.5 text-right">{formatMoney(minor, currency)}</td>
          </tr>
        ))}
        <tr className="font-semibold text-navy">
          <th scope="row" className="border-t border-navy pt-2 pr-4 text-left">Total contracted value</th>
          <td className="num border-t border-navy pt-2 text-right"><span className="border-b-[3px] border-double border-navy pb-0.5">{formatMoney(summary.contractedMinor, currency)}</span></td>
        </tr>
      </tbody>
    </table>
  );
}

export function Figure({ label, minor, currency, note, tone = "navy" }: { label: string; minor: number; currency: string; note?: string; tone?: "navy" | "caution" | "positive" }) {
  const color = { navy: "text-navy", caution: "text-caution", positive: "text-positive" }[tone];
  return (
    <div>
      <dt className="text-sm text-muted">{label}</dt>
      <dd className={`num mt-0.5 font-serif text-2xl font-medium ${color}`}>{formatMoney(minor, currency)}</dd>
      {note && <dd className="text-[13px] text-muted">{note}</dd>}
    </div>
  );
}

export function Disclosure({ summary, children }: { summary: string; children: React.ReactNode }) {
  return (
    <details className="group">
      <summary className="inline-block text-sm font-medium text-link underline decoration-link/40 underline-offset-2">{summary}</summary>
      <div className="mt-3 rounded-sm border border-line bg-canvas p-4">{children}</div>
    </details>
  );
}
