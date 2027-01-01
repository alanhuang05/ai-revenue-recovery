"use client";

import type { ShowcaseFinding } from "@/demo/showcase";
import { Icon, type IconName } from "../icons";
import { Marked } from "./frame";
import { useTabs } from "./use-tabs";

function Step({ icon, label, source, children, last = false }: { icon: IconName; label: string; source?: string; children: React.ReactNode; last?: boolean }) {
  return (
    <li className="relative flex gap-4 pb-6 last:pb-0">
      {!last && <span aria-hidden="true" className="absolute top-9 bottom-0 left-4 w-px bg-brand/30" />}
      <span className={`flex size-8 shrink-0 items-center justify-center rounded-control ${last ? "bg-caution-tint text-caution" : "bg-tint text-brand-hover"}`}><Icon name={icon} className="size-4" /></span>
      <div className="min-w-0 flex-1 pt-1">
        <h3 className="text-sm font-semibold">{label}</h3>
        <div className="mt-1 text-[15px]">{children}</div>
        {source && <p className="mt-1.5 font-mono text-[11.5px] break-all text-muted">{source}</p>}
      </div>
    </li>
  );
}

export function Assessment({ findings }: { findings: ShowcaseFinding[] }) {
  const { selected, tab, panel } = useTabs(findings.length);
  const f = findings[selected]!;
  return (
    <div className="overflow-hidden rounded-[12px] border border-line bg-white lg:grid lg:grid-cols-[24rem_minmax(0,1fr)]">
      <div role="tablist" aria-label="Findings in the Acme assessment" aria-orientation="vertical" className="flex flex-col border-b border-line bg-canvas lg:border-r lg:border-b-0">
        {findings.map((x, i) => (
          <button key={x.ref} {...tab(i)} className={`relative flex w-full items-center justify-between gap-4 border-b border-line px-5 py-5 text-left transition-colors duration-200 last:border-b-0 sm:px-7 lg:flex-1 lg:py-7 ${selected === i ? "bg-white" : "hover:bg-hover"}`}>
            <span aria-hidden="true" className={`absolute inset-y-0 left-0 w-[3px] bg-brand transition-opacity duration-200 ${selected === i ? "opacity-100" : "opacity-0"}`} />
            <span><span className="block font-semibold">{x.ref}</span><span className="block text-sm text-muted">{x.kind}</span></span>
            <span className="num text-2xl font-semibold tracking-[-0.03em]">{x.difference}</span>
          </button>
        ))}
      </div>
      <div {...panel} className="min-w-0 p-5 sm:p-8">
        <div key={f.ref} className="animate-rise">
          <p className="mb-6 text-lg font-semibold tracking-[-0.015em]">{f.title}</p>
          <ol>
            <Step icon="obligations" label="What the contract says" source={`${f.contract.file}${f.contract.clause ? `, clause ${f.contract.clause}` : ""}`}>“<Marked text={f.contract.quote} phrase={`${f.expected}.00`} />”</Step>
            <Step icon="evidence" label={`What ${f.acceptance.by} accepted on ${f.acceptance.date}`} source={f.acceptance.file}>“{f.acceptance.quote}”</Step>
            <Step icon="invoices" label="What was invoiced" source={f.lines.length ? "08-invoice-export.csv" : undefined}>
              {f.lines.length ? f.lines.map((l) => <p key={l.number}>{l.number}, {l.date}: {l.description}, <span className="num">{l.amount}</span></p>) : <p>No invoice line in the demo exports is matched to {f.ref}.</p>}
            </Step>
            <Step icon="findings" label="What is left" last>
              <p className="num flex flex-wrap items-baseline gap-x-2 text-lg"><span>{f.expected}</span><span className="text-muted">−</span><span>{f.invoiced}</span><span className="text-muted">=</span><strong className="text-2xl font-semibold tracking-[-0.03em] text-caution">{f.difference}</strong></p>
            </Step>
          </ol>
        </div>
      </div>
    </div>
  );
}
