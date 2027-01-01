"use client";

import type { ShowcaseFinding } from "@/demo/showcase";
import { Icon, type IconName } from "../icons";
import { Frame, Marked } from "./frame";
import { useTabs } from "./use-tabs";

const STAGES: [icon: IconName, short: string, title: string, body: string][] = [
  ["documents", "Upload", "Upload documents", "Add the contract, change orders, delivery records, acceptance messages and the invoice export. Files stay on your computer."],
  ["obligations", "Extract", "Extract obligations", "AI proposes each fee, its billing condition and the exact clause. Code checks that the wording exists in the source."],
  ["evidence", "Match", "Match delivery evidence", "Delivery records and customer acceptances are linked to the obligation they support. You confirm each link."],
  ["invoices", "Reconcile", "Reconcile invoices", "Fixed calculation rules compare every billable obligation with its invoice lines, net of credits."],
  ["findings", "Review", "Review findings", "A named reviewer confirms, dismisses or defers each finding. The decision and its reason are recorded."],
];
const DOCUMENTS = [["PDF", "01-statement-of-work.pdf", "Original contract"], ["DOCX", "03-change-order-2.docx", "Change order"], ["TXT", "06-delivery-log.txt", "Delivery evidence"], ["TXT", "07-acceptance-correspondence.txt", "Acceptance evidence"], ["CSV", "08-invoice-export.csv", "Invoice export"]];

const pill = "inline-flex items-center gap-1 rounded-[5px] px-2 py-0.5 text-[13px] font-medium whitespace-nowrap";
const card = "rounded-control border border-line bg-white px-4 py-3.5";

function Record({ icon, label, file, children }: { icon: IconName; label: string; file: string; children: React.ReactNode }) {
  return (
    <div className={card}>
      <p className="flex items-center gap-2 text-[13px] font-medium text-brand-hover"><Icon name={icon} className="size-4" />{label}</p>
      <div className="mt-1.5 text-sm">{children}</div>
      <p className="mt-1.5 font-mono text-[11.5px] break-all text-muted">{file}</p>
    </div>
  );
}

function Preview({ stage, m4, m2, delivery }: { stage: number; m4: ShowcaseFinding; m2: ShowcaseFinding; delivery: string }) {
  if (stage === 0) return (
    <ul className="divide-y divide-line">
      {DOCUMENTS.map(([type, name, category]) => (
        <li key={name} className="flex items-center gap-3 px-4 py-3.5 sm:px-6">
          <span className="flex h-9 w-11 shrink-0 items-center justify-center rounded-[5px] border border-line bg-canvas font-mono text-[11px] font-medium text-brand-hover">{type}</span>
          <span className="min-w-0 flex-1"><span className="block text-sm font-medium break-all">{name}</span><span className="block text-[13px] text-muted">{category}</span></span>
          <span className={`${pill} bg-positive-tint text-positive`}><Icon name="check" className="size-3.5" />Read</span>
        </li>
      ))}
    </ul>
  );
  if (stage === 1) return (
    <div className="grid gap-4 bg-canvas p-4 sm:p-6 md:grid-cols-[1.2fr_1fr]">
      <div className={`${card} text-sm leading-relaxed`}>
        <p className="mb-2 font-mono text-[11.5px] text-muted">{m4.contract.file}</p>
        <p>{m4.contract.clause} <Marked text={m4.contract.quote} phrase={`Fee: ${m4.expected}.00. Billable on the Customer's written acceptance`} /></p>
      </div>
      <div className={card}>
        <div className="flex items-center justify-between gap-2"><p className="font-semibold">M4</p><span className={`${pill} bg-caution-tint text-caution`}>Needs review</span></div>
        <dl className="mt-3 space-y-2 text-sm">{[["Fee", m4.expected], ["Billable on", "Customer acceptance"], ["Clause", m4.contract.clause], ["Wording", "Matches the source"]].map(([k, v]) => <div key={k} className="flex justify-between gap-4 border-t border-line pt-2"><dt className="text-muted">{k}</dt><dd className="num text-right font-medium">{v}</dd></div>)}</dl>
      </div>
    </div>
  );
  if (stage === 2) return (
    <div className="grid items-center gap-3 bg-canvas p-4 sm:p-6 md:grid-cols-[minmax(0,1fr)_2.5rem_minmax(0,1.35fr)] md:gap-0">
      <div className={`${card} border-brand/50`}><p className="font-semibold">M4: ERP and Billing Integrations</p><p className="num mt-1 text-2xl font-semibold tracking-[-0.03em]">{m4.expected}</p><p className="mt-1 text-sm text-muted">Billable on customer acceptance</p></div>
      <svg viewBox="0 0 40 200" preserveAspectRatio="none" fill="none" stroke="#087e89" strokeWidth="1.5" aria-hidden="true" className="hidden h-44 w-10 md:block"><path vectorEffect="non-scaling-stroke" d="M0 100H14Q20 100 20 90V60Q20 50 26 50H40M14 100Q20 100 20 110V140Q20 150 26 150H40" /></svg>
      <div className="space-y-3">
        <Record icon="evidence" label="Delivered, 10 July 2026" file="06-delivery-log.txt">“{delivery}”</Record>
        <Record icon="check" label={`Accepted, ${m4.acceptance.date}`} file={m4.acceptance.file}>“{m4.acceptance.quote}”</Record>
      </div>
    </div>
  );
  if (stage === 3) return (
    <div>
      {[m2, m4].map((f) => (
        <div key={f.ref} className="border-b border-line px-4 py-5 last:border-0 sm:px-6">
          <p className="font-semibold">{f.ref}: {f.title.split(": ")[1]}</p>
          <dl className="mt-3 text-sm">
            <div className="flex justify-between gap-4 py-1.5"><dt className="text-muted">Agreed fee</dt><dd className="num">{f.expected}</dd></div>
            {f.lines.length ? f.lines.map((l) => <div key={l.number} className="flex justify-between gap-4 py-1.5"><dt className="text-muted">Less {l.number}, {l.date}</dt><dd className="num">{l.amount}</dd></div>)
              : <div className="flex justify-between gap-4 py-1.5"><dt className="text-muted">No invoice line is matched</dt><dd className="num">{f.invoiced}</dd></div>}
            <div className="mt-1 flex justify-between gap-4 border-t border-ink/60 pt-2.5 font-semibold"><dt>Difference</dt><dd className="num text-caution">{f.difference}</dd></div>
          </dl>
        </div>
      ))}
    </div>
  );
  return (
    <div className="grid gap-4 p-4 sm:p-6 md:grid-cols-[1.25fr_1fr]">
      <div>
        <span className={`${pill} bg-caution-tint text-caution`}>Needs review</span>
        <p className="mt-3 font-semibold">{m4.title}</p>
        <p className="num mt-2 text-4xl font-semibold tracking-[-0.04em] text-caution">{m4.difference}</p>
        <p className="mt-1 text-sm text-muted">Potential. Not counted as confirmed until a reviewer decides.</p>
        <p className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted">{["Contract", "Delivery", "Acceptance"].map((s) => <span key={s} className="inline-flex items-center gap-1"><Icon name="documents" className="size-3.5 text-brand" />{s}</span>)}</p>
      </div>
      <ul className="space-y-2 text-sm">
        {[["Confirm", "The finding is correct"], ["Dismiss", "It is wrong or does not apply"], ["Defer", "Decide later"]].map(([a, b]) => <li key={a} className="rounded-control border border-line bg-canvas px-3.5 py-2.5"><span className="font-medium">{a}</span><span className="block text-muted">{b}</span></li>)}
      </ul>
    </div>
  );
}

export function Walkthrough({ m4, m2, delivery }: { m4: ShowcaseFinding; m2: ShowcaseFinding; delivery: string }) {
  const { selected, tab, panel } = useTabs(STAGES.length);
  return (
    <div className="grid gap-6 lg:grid-cols-[22rem_minmax(0,1fr)] lg:gap-12">
      <div>
        <div role="tablist" aria-label="Product walkthrough" className="grid grid-cols-5 border-b border-line lg:block lg:border-b-0 lg:border-l">
          {STAGES.map(([icon, short, title, body], i) => {
            const on = selected === i;
            return (
              <button key={title} {...tab(i)} aria-label={title} className={`relative flex min-h-16 flex-col items-center gap-1.5 px-0.5 pt-2 pb-3 text-center transition-colors duration-200 lg:min-h-0 lg:w-full lg:flex-row lg:items-start lg:gap-3.5 lg:px-6 lg:py-4 lg:text-left ${on ? "text-ink" : "text-muted hover:text-ink"}`}>
                <span aria-hidden="true" className={`absolute inset-x-0 -bottom-px h-0.5 bg-brand transition-[opacity,transform] duration-250 lg:inset-x-auto lg:inset-y-0 lg:-left-px lg:h-auto lg:w-0.5 ${on ? "opacity-100" : "scale-50 opacity-0"}`} />
                <Icon name={icon} className={`size-5 lg:mt-0.5 ${on ? "text-brand" : ""}`} />
                <span className="text-[13px] font-medium lg:hidden">{short}</span>
                <span className="hidden lg:block"><span className="block text-base font-semibold">{i + 1}. {title}</span>
                  <span className={`grid transition-[grid-template-rows,opacity] duration-300 ${on ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}><span className="overflow-hidden text-[15px] leading-relaxed text-muted"><span className="block pt-1">{body}</span></span></span>
                </span>
              </button>
            );
          })}
        </div>
        <div className="mt-5 lg:hidden"><p className="font-semibold">{selected + 1}. {STAGES[selected]![2]}</p><p className="mt-1 text-muted">{STAGES[selected]![3]}</p></div>
      </div>
      <div {...panel} className="min-w-0 rounded-[12px] lg:min-h-[28rem]">
        <p className="sr-only">{STAGES[selected]![3]}</p>
        <Frame title={STAGES[selected]![2]}><div key={selected} className="animate-rise"><Preview stage={selected} m4={m4} m2={m2} delivery={delivery} /></div></Frame>
      </div>
    </div>
  );
}
