import Link from "next/link";
import { loadDemo } from "./actions";
import { ActionForm } from "@/components/form";
import { buttonClass } from "@/components/styles";
import { Statement } from "@/components/ui";

const STEPS = [
  ["Agreed", "Billing milestones, fees and change orders are read from your contracts, each with its clause and exact wording."],
  ["Delivered", "Delivery records and customer acceptances show which amounts have become billable."],
  ["Invoiced", "Every obligation is compared with the invoice lines and credits in your accounting export."],
];

export default function Landing() {
  return (
    <main>
      <header className="bg-navy text-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
          <span className="font-serif text-lg font-medium">RevenueLens</span>
          <Link href="/dashboard" className="text-sm font-medium underline underline-offset-4">Open workspace</Link>
        </div>
        <div className="mx-auto grid max-w-6xl gap-10 px-5 pt-10 pb-16 lg:grid-cols-[1.15fr_1fr] lg:items-center lg:pt-16 lg:pb-20">
          <div>
            <h1 className="font-serif text-4xl leading-tight font-medium text-white sm:text-5xl">Find the revenue your projects earned but never billed.</h1>
            <p className="mt-5 max-w-xl text-lg text-[#cdd6e6]">RevenueLens reconciles contracts, completed work, approved changes, and invoices to identify missed billing with traceable evidence.</p>
            <div className="mt-8">
              <ActionForm action={loadDemo} submit="Load demo project" pendingLabel="Loading demo…" tone="secondary" />
              <p className="mt-1 text-sm text-[#cdd6e6]">Uses synthetic documents. No account or API key needed.</p>
            </div>
          </div>
          <div className="rounded bg-white p-6 text-ink">
            <p className="font-semibold text-navy">Acme Customer Portal Redevelopment</p>
            <p className="mb-4 text-sm text-muted">Example statement from the synthetic demo project</p>
            <Statement currency="USD" caption="Example reconciliation statement" summary={{
              contractedMinor: 11800000, invoicedMinor: 9000000, allocatedMinor: 9000000, unallocatedMinor: 0,
              discrepancyMinor: 2300000, needsEvidenceMinor: 0, notYetInvoiceableMinor: 500000, overbilledMinor: 0,
            }} />
          </div>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-5 py-14">
        <h2 className="max-w-2xl font-serif text-2xl font-medium">An independent check between the systems you already use</h2>
        <div className="mt-8 grid gap-8 md:grid-cols-3">
          {STEPS.map(([title, body]) => (
            <div key={title} className="border-t-2 border-navy pt-3">
              <h3 className="font-semibold">{title}</h3>
              <p className="mt-1 text-muted">{body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="border-y border-line bg-white">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 py-14 md:grid-cols-2">
          <div>
            <h2 className="font-serif text-2xl font-medium">What a finding gives you</h2>
            <ul className="mt-4 list-disc space-y-2 pl-5">
              <li>The expected amount, the invoiced amount and the difference.</li>
              <li>The clause, acceptance and invoice lines behind it, quoted from the source.</li>
              <li>What is missing, and other ways to explain the gap.</li>
              <li>A recorded decision by a named reviewer.</li>
            </ul>
          </div>
          <div>
            <h2 className="font-serif text-2xl font-medium">What it will not do</h2>
            <ul className="mt-4 list-disc space-y-2 pl-5">
              <li>Count work without an approved price as missed billing.</li>
              <li>Treat a gap in an incomplete export as proof that no invoice was sent.</li>
              <li>Confirm an amount without a person.</li>
              <li>Contact your clients, issue invoices or change your accounting records.</li>
            </ul>
          </div>
        </div>
      </section>
      <footer className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-10 text-sm text-muted">
        <p>Local validation build. Not yet suitable for hosted, multi-customer use.</p>
        <Link href="/dashboard" className={buttonClass("primary")}>Open workspace</Link>
      </footer>
    </main>
  );
}
