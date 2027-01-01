import Link from "next/link";
import { loadDemo } from "./actions";
import { Logo } from "@/components/brand/logo";
import { ActionForm } from "@/components/form";
import { Icon } from "@/components/icons";
import { Assessment } from "@/components/marketing/assessment";
import { Marked } from "@/components/marketing/frame";
import { HeroDemo } from "@/components/marketing/hero-demo";
import { Reveal } from "@/components/marketing/reveal";
import { SiteNav } from "@/components/marketing/site-nav";
import { Walkthrough } from "@/components/marketing/walkthrough";
import { buttonClass } from "@/components/styles";
import { EVIDENCE } from "@/demo/fixtures";
import { clauses, findings, rows, totals, uncounted } from "@/demo/showcase";
import { BRAND } from "@/lib/brand";

const wrap = "mx-auto max-w-[82rem] px-5 sm:px-8";
const heading = "display text-[2.125rem] sm:text-[3rem]";

const PRINCIPLES = [
  ["Source-linked findings", "Every finding quotes the clause, the acceptance and the invoice line behind it. Each quotation is checked against the file it came from."],
  ["Deterministic calculations", "Totals and differences come from fixed rules. The same records always give the same result, and the model never produces an amount due."],
  ["Human review and approval", "Nothing counts as confirmed until a person decides. Signatures, links and invoice coverage also need someone to check them."],
  ["Conservative with uncertainty", "An unsigned change order or an incomplete export is reported as insufficient evidence, with what is missing. It is never added to the total."],
];

export default function Landing() {
  const [m4, co2, m2] = findings as [(typeof findings)[number], (typeof findings)[number], (typeof findings)[number]];
  const m4Delivery = EVIDENCE["06-delivery-log.txt"]!.delivery.find((d) => d.title === "M4 delivered")!.quote!;
  const demo = (size: "md" | "lg", label = "Explore the demo", tone: "primary" | "onDeep" = "primary") => <ActionForm action={loadDemo} submit={label} pendingLabel="Loading demo…" size={size} tone={tone} />;

  return (
    <>
      <a href="#content" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-control focus:bg-white focus:p-3">Skip to content</a>
      <SiteNav demo={demo("md", "Explore demo")} />
      <main id="content" className="overflow-x-clip">
        <section className={`${wrap} grid grid-cols-[minmax(0,1fr)] items-center gap-12 pt-10 pb-20 sm:pt-16 lg:min-h-[calc(100dvh-4rem)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.18fr)] lg:gap-16 lg:py-14`}>
          <div className="motion-safe:animate-enter">
            <p className="text-[15px] font-medium text-brand">AI revenue assurance</p>
            <h1 className="display mt-5 text-[2.75rem] sm:text-[3.75rem] xl:text-[4.5rem]">{BRAND.headline}</h1>
            <p className="mt-6 max-w-lg text-lg leading-relaxed text-muted">{BRAND.description}</p>
            <p className="mt-4 max-w-lg font-medium">{BRAND.audience}</p>
            <div className="mt-9 flex flex-wrap gap-3">
              {demo("lg")}
              <a href="#how-it-works" className={buttonClass("secondary", "lg")}>See how it works</a>
            </div>
            <p className="mt-3 text-sm text-muted">The demo uses synthetic documents. No account or API key needed.</p>
          </div>
          <div className="relative motion-safe:animate-enter [animation-delay:120ms]">
            <div aria-hidden="true" className="absolute -inset-x-5 -top-8 -bottom-5 bg-tint sm:-inset-x-8 sm:rounded-[16px] lg:-top-12 lg:-right-[max(2rem,calc((100vw-82rem)/2+2rem))] lg:left-16 lg:bottom-0 lg:rounded-r-none" />
            <div className="relative"><HeroDemo rows={rows} totals={totals} clauses={clauses} findings={findings} /></div>
          </div>
        </section>

        <section id="product" className="border-y border-line bg-white">
          <div className={`${wrap} py-20 sm:py-28`}>
            <Reveal className="grid gap-5 lg:grid-cols-2 lg:items-end lg:gap-16">
              <h2 className={heading}>Three records that rarely meet, compared line by line.</h2>
              <p className="max-w-xl text-lg text-muted">The contract sits with legal, acceptance sits in email, and invoices sit in accounting. Quorent reads all three and shows where they disagree.</p>
            </Reveal>
            <div className="mt-14 grid gap-12 lg:grid-cols-3 lg:gap-0 lg:divide-x lg:divide-line">
              <Reveal className="lg:pr-9">
                <div className="flex h-60 flex-col justify-center rounded-[10px] bg-canvas p-5">
                  <div className="rounded-[6px] border border-line bg-white px-5 py-4 text-sm leading-relaxed">
                    <p className="mb-2 font-mono text-[11.5px] text-muted">{m2.contract.file}</p>
                    <p>{m2.contract.clause} <Marked text={m2.contract.quote.split(" Target date")[0]!} phrase={`Fee: ${m2.expected}.00.`} /></p>
                  </div>
                </div>
                <h3 className="mt-6 text-xl font-semibold tracking-[-0.02em]">What was agreed.</h3>
                <p className="mt-2 text-muted">Quorent extracts commercial terms, milestones, and billing obligations from contracts.</p>
              </Reveal>
              <Reveal delay={90} className="lg:px-9">
                <div className="flex h-60 flex-col justify-center rounded-[10px] bg-canvas p-5">
                  <div className="rounded-[6px] border border-line bg-white px-5 py-3.5 text-sm">
                    <p>“{co2.acceptance.quote}”</p>
                    <p className="mt-1.5 text-[13px] text-muted">{co2.acceptance.by}, {co2.acceptance.date}</p>
                  </div>
                  <span aria-hidden="true" className="ml-8 h-6 w-px bg-brand/50" />
                  <div className="flex items-center justify-between gap-3 rounded-[6px] border border-brand/45 bg-white px-5 py-3 text-sm">
                    <span className="flex items-center gap-2 font-semibold"><Icon name="link" className="size-4 text-brand" />CO-2: Single sign-on</span><span className="num font-semibold">{co2.expected}</span>
                  </div>
                </div>
                <h3 className="mt-6 text-xl font-semibold tracking-[-0.02em]">What was delivered.</h3>
                <p className="mt-2 text-muted">Quorent connects customer acceptance, completed work, and approved changes to those obligations.</p>
              </Reveal>
              <Reveal delay={180} className="lg:pl-9">
                <div className="flex h-60 flex-col justify-center rounded-[10px] bg-canvas p-5">
                  <dl className="rounded-[6px] border border-line bg-white px-5 py-3 text-sm">
                    <div className="flex justify-between gap-4 py-2"><dt className="text-muted">M2 agreed fee</dt><dd className="num">{m2.expected}</dd></div>
                    <div className="flex justify-between gap-4 border-t border-line py-2"><dt className="text-muted">{m2.lines[0]!.number}, {m2.lines[0]!.date}</dt><dd className="num">{m2.lines[0]!.amount}</dd></div>
                    <div className="flex items-baseline justify-between gap-4 border-t border-ink/60 pt-2.5 pb-1 font-semibold"><dt>Not invoiced</dt><dd className="num text-xl tracking-[-0.02em] text-caution">{m2.difference}</dd></div>
                  </dl>
                </div>
                <h3 className="mt-6 text-xl font-semibold tracking-[-0.02em]">What was invoiced.</h3>
                <p className="mt-2 text-muted">Quorent compares billable obligations against invoice records to identify potential discrepancies.</p>
              </Reveal>
            </div>
          </div>
        </section>

        <section id="how-it-works">
          <div className={`${wrap} py-20 sm:py-28`}>
            <Reveal><h2 className={`${heading} max-w-3xl`}>From a folder of documents to a reviewed finding.</h2></Reveal>
            <Reveal className="mt-12"><Walkthrough m4={m4} m2={m2} delivery={m4Delivery} /></Reveal>
          </div>
        </section>

        <section id="assessment" className="border-t border-line bg-white">
          <div className={`${wrap} py-20 sm:py-28`}>
            <Reveal className="grid gap-8 lg:grid-cols-[1.1fr_1fr] lg:items-end lg:gap-16">
              <div>
                <h2 className="text-lg font-medium text-muted">Potentially missed billing in the Acme demo assessment</h2>
                <p className="num mt-2 text-[4.5rem] leading-none font-semibold tracking-[-0.055em] sm:text-[8rem]">{totals.missed}</p>
              </div>
              <p className="max-w-lg text-lg text-muted">Acme is a fictional customer. Of {totals.contracted} contracted, {totals.invoiced} was invoiced and {totals.pending} is not yet invoiceable. Three findings explain the rest. Choose one to follow it back to its source.</p>
            </Reveal>
            <Reveal className="mt-12"><Assessment findings={findings} /></Reveal>
            <Reveal className="mt-10 grid gap-x-16 gap-y-8 md:grid-cols-2">
              <div>
                <h3 className="font-semibold">Three amounts that are never mixed</h3>
                <dl className="mt-3 text-[15px]">
                  {[["Potential", "Calculated from the records. Nobody has checked it yet."], ["Confirmed", "A reviewer agrees it was billable and not invoiced."], ["Resolved", "It has since been invoiced or settled. This still does not mean it was paid."]].map(([k, v]) => <div key={k} className="grid grid-cols-[6.5rem_1fr] gap-3 border-t border-line py-2.5"><dt className="font-medium">{k}</dt><dd className="text-muted">{v}</dd></div>)}
                </dl>
              </div>
              <div>
                <h3 className="font-semibold">What the {totals.missed} leaves out</h3>
                <dl className="mt-3 text-[15px]">
                  <div className="grid grid-cols-[6.5rem_1fr] gap-3 border-t border-line py-2.5"><dt className="num font-medium">{uncounted.ref}, {uncounted.amount}</dt><dd className="text-muted">The change order is unsigned. The customer wrote that it “looks good in principle”. That is not an approval.</dd></div>
                  <div className="grid grid-cols-[6.5rem_1fr] gap-3 border-t border-line py-2.5"><dt className="font-medium">Data export</dt><dd className="text-muted">Built after a verbal request, with no change order. It is listed as scope exposure, with no price.</dd></div>
                </dl>
              </div>
            </Reveal>
          </div>
        </section>

        <section id="trust" className="on-deep bg-deep text-white">
          <div className={`${wrap} grid gap-14 py-20 sm:py-28 lg:grid-cols-2 lg:gap-20`}>
            <Reveal className="lg:sticky lg:top-28 lg:self-start">
              <h2 className="display text-[2.5rem] text-white sm:text-[3.75rem]">AI extracts.<br />Deterministic software calculates.<br /><span className="text-brand-bright">Humans decide.</span></h2>
            </Reveal>
            <div>
              {PRINCIPLES.map(([title, body]) => (
                <Reveal key={title} className="border-t border-deep-line py-7 first:border-t-0 first:pt-0 lg:first:pt-2">
                  <h3 className="text-xl font-semibold tracking-[-0.02em] text-white">{title}</h3>
                  <p className="mt-2 max-w-lg text-deep-muted">{body}</p>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        <section>
          <Reveal className={`${wrap} flex flex-col items-start gap-8 py-20 sm:py-28 lg:flex-row lg:items-end lg:justify-between`}>
            <h2 className="display max-w-3xl text-[2.5rem] sm:text-[4rem]">Follow one project from contract to finding.</h2>
            <div>
              <div className="flex flex-wrap gap-3">{demo("lg")}<Link href="/projects/new" className={buttonClass("secondary", "lg")}>Start an assessment</Link></div>
              <p className="mt-3 text-sm text-muted">Runs on this computer with synthetic documents.</p>
            </div>
          </Reveal>
        </section>
      </main>

      <footer className="border-t border-line bg-white">
        <div className={`${wrap} flex flex-wrap items-center gap-x-10 gap-y-5 py-10`}>
          <div className="mr-auto"><Logo className="h-6" /><p className="mt-2 text-sm text-muted">{BRAND.tagline}</p></div>
          <nav aria-label="Footer" className="flex flex-wrap gap-x-7 gap-y-1 text-sm font-medium">
            {[["#product", "Product"], ["#how-it-works", "How it works"], ["#assessment", "Example assessment"], ["#trust", "Method"]].map(([href, label]) => <a key={href} href={href} className="flex min-h-10 items-center text-muted transition-colors duration-150 hover:text-ink">{label}</a>)}
            <Link href="/dashboard" className="flex min-h-10 items-center text-muted transition-colors duration-150 hover:text-ink">Open workspace</Link>
          </nav>
        </div>
      </footer>
    </>
  );
}
