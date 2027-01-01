import type { Metadata } from "next";
import { createProject } from "@/app/actions";
import { ActionForm } from "@/components/form";
import { Field, PageHeader, Panel } from "@/components/ui";
import { SUPPORTED_CURRENCIES } from "@/lib/money";

export const metadata: Metadata = { title: "New assessment" };

export default function NewProject() {
  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-6 sm:px-8 sm:py-9">
      <PageHeader title="New assessment" description="One project for one customer. Choose a fixed-fee engagement with milestones or change orders." />
      <Panel>
        <ActionForm action={createProject} submit="Create assessment" pendingLabel="Creating…">
          <div className="grid items-end gap-x-5 gap-y-5 sm:grid-cols-2">
            <Field label="Customer name"><input className="field" name="customerName" required maxLength={160} /></Field>
            <Field label="Project name"><input className="field" name="name" required maxLength={160} /></Field>
            <Field label="Original contract value" hint="Before amendments. Used to check that no terms are missing."><input className="field num" name="contractValue" required inputMode="decimal" placeholder="100,000.00" /></Field>
            <Field label="Currency" hint="One currency per assessment. Amounts are never converted.">
              <select className="field" name="currency" defaultValue="USD">{SUPPORTED_CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select>
            </Field>
            <Field label="Period start"><input className="field" type="date" name="periodStart" required /></Field>
            <Field label="Period end" hint="Conditions met after this date are not assessed."><input className="field" type="date" name="periodEnd" required /></Field>
          </div>
        </ActionForm>
      </Panel>
    </main>
  );
}
