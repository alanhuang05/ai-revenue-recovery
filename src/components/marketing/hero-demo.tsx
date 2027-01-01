"use client";

import { useEffect, useRef, useState } from "react";
import type { ShowcaseFinding, ShowcaseRow } from "@/demo/showcase";
import { Icon } from "../icons";
import { Frame, Marked } from "./frame";

type Props = {
  rows: ShowcaseRow[]; totals: { contracted: string; invoiced: string; missed: string; pending: string };
  clauses: { ref: string; clause: string; quote: string; amount: string }[]; findings: ShowcaseFinding[];
};
/** Title, and how long the stage stays before the next one. The last stage stays. */
const STAGES: [title: string, ms: number][] = [
  ["Read the contract", 2000], ["Find the billing milestones", 2800], ["Match customer acceptance", 3200], ["Compare invoice records", 3200], ["Identify discrepancies", 3000], ["Total for review", 0],
];
const LAST = STAGES.length;

/** Counts up once to a total that was already calculated. */
function Total({ value, active }: { value: string; active: boolean }) {
  const target = Number(value.replace(/\D/g, ""));
  const [shown, setShown] = useState(target);
  useEffect(() => {
    if (!active || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / 1000);
      setShown(Math.round((target * (1 - (1 - t) ** 3)) / 100) * 100);
      if (t < 1) frame = requestAnimationFrame(tick);
      else setShown(target);
    };
    frame = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(frame); setShown(target); };
  }, [active, target]);
  return <>${shown.toLocaleString("en-US")}</>;
}

export function HeroDemo({ rows, totals, clauses, findings }: Props) {
  // Starts complete, so the finished state is what shows without scripts or with reduced motion.
  const [stage, setStage] = useState(LAST);
  const [playing, setPlaying] = useState(false);
  const [ready, setReady] = useState(false);
  const figure = useRef<HTMLElement>(null);

  // Waits at the first stage until enough of it is on screen to follow. On a phone it sits below the headline.
  useEffect(() => {
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = setTimeout(() => { if (!still) setStage(1); setReady(true); }, 80);
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      observer.disconnect();
      if (!still) setTimeout(() => setPlaying(true), 120);
    }, { threshold: 0.35 });
    if (figure.current) observer.observe(figure.current);
    return () => { clearTimeout(timer); observer.disconnect(); };
  }, []);
  useEffect(() => {
    if (!playing || stage >= LAST) return;
    const timer = setTimeout(() => setStage(stage + 1), STAGES[stage - 1]![1]);
    return () => clearTimeout(timer);
  }, [playing, stage]);

  const finished = stage === LAST;
  const reading = stage <= 2;
  const show = (from: number) => `transition-[opacity,transform] duration-400 ${stage >= from ? "opacity-100" : "translate-y-1 opacity-0"}`;
  const after = (from: number, ms: number) => ({ transitionDelay: stage === from ? `${ms}ms` : "0ms" });
  const m4 = findings.find((f) => f.ref === "M4")!;
  const m2 = findings.find((f) => f.ref === "M2")!;

  return (
    <figure ref={figure} data-testid="hero-demo" data-stage={stage}>
      <p className="sr-only">
        Illustration using synthetic data. Billing milestones are read from a contract, matched to customer acceptance, and compared with invoices.
        Of {totals.contracted} contracted, {totals.invoiced} was invoiced and {totals.pending} is not yet invoiceable. {findings.map((f) => `${f.title}, ${f.difference}`).join(". ")}. Potentially missed billing is {totals.missed}.
      </p>
      <div aria-hidden="true" className="demo-stage transition-opacity duration-300" data-ready={ready ? "" : undefined}>
        <Frame title="Acme Customer Portal Redevelopment">
          <div className="relative">
            <div className={`transition-opacity duration-400 ${reading ? "opacity-0" : "opacity-100"}`}>
              <div className="grid grid-cols-3 gap-x-4 gap-y-3 border-b border-line px-4 py-4 sm:grid-cols-[1fr_auto_auto_auto] sm:items-end sm:gap-x-6 sm:px-5">
                <div className="col-span-3 sm:col-span-1">
                  <p className="text-[13px] text-muted">Potentially missed billing</p>
                  <p className={`num mt-0.5 text-[2.25rem] leading-none font-semibold tracking-[-0.04em] transition-colors duration-400 ${finished ? "text-caution" : "text-control"}`}>{finished ? <Total value={totals.missed} active={playing} /> : "—"}</p>
                </div>
                {([["Contracted", totals.contracted, 3], ["Invoiced", totals.invoiced, 4], ["Not yet invoiceable", totals.pending, 5]] as const).map(([label, value, from]) => (
                  <div key={label} className={show(from)} style={after(from, 700)}><p className="text-[13px] text-muted">{label}</p><p className="num font-semibold tracking-[-0.02em]">{value}</p></div>
                ))}
              </div>
              <table className="w-full table-fixed text-left text-[13px]">
                <thead className="text-muted"><tr className="border-b border-line bg-canvas [&>th]:py-2 [&>th]:font-medium">
                  <th className="pl-4 sm:pl-5">Obligation</th><th className="w-[19%] text-right sm:w-[5rem]">Agreed</th><th className="w-[19.5%] text-right sm:w-[5.5rem]">Accepted</th><th className="w-[18.5%] text-right sm:w-[5.25rem]">Invoiced</th><th className="w-[22.5%] pr-4 text-right sm:w-[6rem] sm:pr-5">Left</th>
                </tr></thead>
                <tbody>{rows.map((r, i) => {
                  const flagged = r.missed && stage >= 5;
                  return (
                    <tr key={r.ref} style={after(5, i * 120)} className={`border-b border-line transition-colors duration-400 last:border-0 [&>td]:h-9 ${flagged ? "bg-caution-tint" : ""}`}>
                      <td className="truncate pl-4 sm:pl-5"><span className="font-semibold">{r.ref}</span><span className="ml-2 hidden text-muted sm:inline">{r.name}</span></td>
                      <td className="num text-right">{r.agreed}</td>
                      <td className="num text-right"><span className={`inline-flex items-center gap-1 ${show(3)}`} style={after(3, 300 + i * 140)}>{r.accepted ? <><Icon name="check" className="hidden size-3.5 text-brand sm:block" />{r.accepted}</> : <span className="text-muted">Open</span>}</span></td>
                      <td className="num text-right"><span className={`inline-block ${show(4)}`} style={after(4, 300 + i * 140)}>{r.invoiced}</span></td>
                      <td className={`num pr-4 text-right sm:pr-5 ${r.missed ? "font-semibold text-caution" : "text-muted"}`}><span className={`inline-block ${show(5)}`} style={after(5, i * 120)}>{r.left}</span></td>
                    </tr>
                  );
                })}</tbody>
              </table>
              <div className="relative h-[5.5rem] border-t border-line bg-canvas text-[13px] sm:h-[4.75rem]">
                {[
                  [3, <><strong className="font-semibold">Acceptance matched to M4.</strong> “{m4.acceptance.quote.split(". ")[0]}.” <span className="text-muted">{m4.acceptance.by}, {m4.acceptance.date}</span></>],
                  [4, <><strong className="font-semibold">{m2.lines[0]!.number} matched to M2.</strong> {m2.lines[0]!.description}, {m2.lines[0]!.amount}. <span className="text-muted">No invoice line names M4 or CO-2.</span></>],
                  [5, <><strong className="font-semibold">Three differences.</strong> M4 and CO-2 were accepted and not invoiced. M2 was agreed at {m2.expected} and invoiced at {m2.invoiced}.</>],
                  [6, <><strong className="font-semibold">Waiting for a person.</strong> These amounts are potential until a reviewer confirms them. Nothing has been recovered.</>],
                ].map(([from, body]) => <p key={from as number} className={`absolute inset-0 flex items-center px-4 transition-opacity duration-400 sm:px-5 ${stage === from ? "opacity-100 delay-200" : "opacity-0"}`}><span>{body}</span></p>)}
              </div>
            </div>

            <div className={`absolute inset-0 overflow-hidden bg-canvas p-4 transition-[opacity,transform] duration-500 sm:p-6 ${reading ? "opacity-100" : "pointer-events-none -translate-x-4 opacity-0"}`}>
              <div className="flex h-full gap-4">
                <div className="min-w-0 flex-1 overflow-hidden rounded-[6px] border border-line bg-white px-4 py-4 shadow-[0_8px_24px_-14px_rgb(18_50_61/0.3)] sm:px-6 sm:py-5">
                  <p className="font-mono text-[11px] text-muted">01-statement-of-work.pdf, page 2</p>
                  <p className="mt-1.5 mb-2.5 text-sm font-semibold">4. Milestones and billing</p>
                  <div className="space-y-2 text-[12px] leading-[1.45]">
                    {clauses.map((c, i) => <p key={c.ref}>{c.clause} <Marked text={c.quote} phrase={`Fee: ${c.amount}.00.`} on={stage >= 2} delay={i * 220} /></p>)}
                  </div>
                </div>
                <ul className="hidden w-32 shrink-0 flex-col gap-2 sm:flex">
                  {clauses.map((c, i) => <li key={c.ref} style={after(2, 250 + i * 220)} className={`rounded-control border border-line bg-white px-3 py-1.5 ${show(2)}`}><span className="block text-[12px] font-medium text-brand-hover">{c.ref}</span><span className="num text-sm font-semibold">{c.amount}</span></li>)}
                </ul>
              </div>
            </div>
          </div>
        </Frame>
      </div>

      <figcaption className="mt-4 flex items-center gap-4 text-[13px] text-muted">
        <span aria-hidden="true" className="flex w-16 shrink-0 gap-1 sm:w-24">{STAGES.map(([title], i) => <span key={title} className={`h-1 flex-1 rounded-full transition-colors duration-300 ${i < stage ? "bg-brand" : "bg-[#bfd9dd]"}`} />)}</span>
        <span className="min-w-0 flex-1"><span className="font-medium text-ink">{STAGES[stage - 1]![0]}</span><span className="block">Illustrative, with synthetic data</span></span>
        <button type="button" onClick={() => { if (finished) { setStage(1); setPlaying(true); } else setPlaying(!playing); }}
          className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-control px-2.5 font-medium text-brand transition-colors duration-150 hover:bg-tint hover:text-brand-hover motion-reduce:hidden">
          <Icon name={finished ? "replay" : playing ? "pause" : "play"} className="size-4" />{finished ? "Replay" : playing ? "Pause" : "Play"}
        </button>
      </figcaption>
    </figure>
  );
}
