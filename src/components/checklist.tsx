import Link from "next/link";
import type { Check, ReadinessInput } from "@/lib/readiness";
import { Icon } from "./icons";
import { Tag } from "./ui";

const NEEDED: { label: string; formats: string; why: string; count: (d: ReadinessInput["documents"]) => number }[] = [
  { label: "Contract and change orders", formats: "PDF, DOCX or TXT", why: "Signed and unsigned. Sets what can be billed, and when.", count: (d) => d.contracts },
  { label: "Delivery records", formats: "PDF, DOCX or TXT", why: "Status reports, release notes or a milestone tracker.", count: (d) => d.delivery },
  { label: "Customer acceptance", formats: "PDF, DOCX or TXT", why: "Sign-off forms or emails that name the milestone.", count: (d) => d.acceptance },
  { label: "Invoice export", formats: "CSV", why: "Every invoice and credit note, including drafts and voids.", count: (d) => d.invoiceExports },
];
/** The four kinds of record an assessment compares. With counts, it shows which are still missing. */
export function NeededDocuments({ documents }: { documents?: ReadinessInput["documents"] }) {
  return (
    <ul className="grid sm:grid-cols-2">
      {NEEDED.map(({ label, formats, why, count }) => {
        const n = documents ? count(documents) : 0;
        return (
          <li key={label} className="border-b border-line px-4 py-4 last:border-b-0 sm:px-6 sm:odd:border-r sm:nth-last-2:border-b-0">
            <div className="flex items-start justify-between gap-3"><p className="font-semibold">{label}</p>{documents && (n ? <Tag tone="positive" icon="check">{n} added</Tag> : <Tag>None yet</Tag>)}</div>
            <p className="text-sm text-muted">{why}</p>
            <p className="mt-1 text-[13px] text-muted">{formats}</p>
          </li>
        );
      })}
    </ul>
  );
}

/** What is settled and what would be reported as a gap if the reconciliation ran now. */
export function BeforeReconciling({ checks, base }: { checks: Check[]; base: string }) {
  return (
    <ul className="grid gap-x-8 gap-y-2 text-sm sm:grid-cols-2">
      {checks.map((c) => (
        <li key={c.label} className="flex items-start gap-2">
          <Icon name={c.done ? "check" : "alert"} className={`mt-0.5 size-4 ${c.done ? "text-positive" : "text-caution"}`} />
          {c.done ? <span className="text-muted">{c.label}<span className="sr-only">, done</span></span> : <span><Link className="link" href={base + c.path}>{c.label}</Link>{c.required && <span className="text-muted"> (required)</span>}</span>}
        </li>
      ))}
    </ul>
  );
}
