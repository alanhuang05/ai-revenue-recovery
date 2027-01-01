/**
 * What the public page shows. The amounts are not written here: the same reconciliation engine the workspace uses
 * is run over the demo fixtures. tests/showcase.test.ts checks the result against the loaded demo project.
 */
import { formatDate } from "@/lib/dates";
import { formatMoney, parseMoney } from "@/lib/money";
import { reconcile, type ReconcileInput } from "@/lib/reconcile";
import { CONTRACTS, EVIDENCE, LINKS } from "./fixtures";

/** The invoice lines in demo/acme, as exported. */
export const INVOICE_LINES: [number: string, date: string, description: string, amount: string][] = [
  ["INV-2041", "2026-03-02", "Milestone M1: Discovery and Solution Design", "15,000.00"],
  ["INV-2048", "2026-04-01", "Milestone M2: UX and Interface Design", "18,000.00"],
  ["INV-2055", "2026-05-04", "Milestone M3: Core Portal Build, first instalment", "20,000.00"],
  ["INV-2063", "2026-06-15", "Milestone M3: Core Portal Build, final instalment including CO-1", "18,500.00"],
  ["CN-0007", "2026-06-22", "Credit against INV-2063, Milestone M3: duplicated environment charge", "-1,500.00"],
  ["INV-2066", "2026-06-22", "Change order CO-3: Legacy data migration", "5,000.00"],
  ["INV-2079", "2026-08-24", "Milestone M5: User Acceptance Testing and Go-Live", "15,000.00"],
];

const minor = (amount: string) => {
  const parsed = parseMoney(amount, "USD");
  if (!parsed.ok) throw new Error(parsed.error);
  return parsed.minor;
};
/** Whole dollars, as every demo amount is. */
export const dollars = (value: number) => formatMoney(value, "USD").replace(/\.00$/, "");

const obligations = Object.entries(CONTRACTS).flatMap(([filename, c]) => c.obligations.map((o) => ({ ...o, filename })));
const deliveries = EVIDENCE["06-delivery-log.txt"]!.delivery;
const acceptances = EVIDENCE["07-acceptance-correspondence.txt"]!.acceptance;
const settled = (title: string) => /^(M\d|CO-[23]) /.test(title);

const input: ReconcileInput = {
  currency: "USD", periodStart: "2026-02-01", periodEnd: "2026-09-30",
  coverage: { status: "complete", start: "2026-02-01", end: "2026-09-30", importCount: 2, unresolvedImports: 0 },
  versions: Object.entries(CONTRACTS).map(([id, c]) => ({ id, label: c.title ?? id, isAmendment: c.title?.startsWith("Change Order") ?? false, executionStatus: id.includes("change-order-4") ? "unknown" : "executed", effectiveDate: c.effective_date })),
  obligations: obligations.map((o) => ({
    id: o.ref, ref: o.ref, description: o.description, versionId: o.filename, trigger: o.trigger, amountMinor: o.amount === null ? null : minor(o.amount),
    currency: o.currency, dueDate: o.due_date, reviewStatus: o.ref === "CO-4" ? "needs_review" : "confirmed",
  })),
  amendments: obligations.flatMap((o) => (o.change_type ? [{ obligationId: o.ref, changeType: o.change_type, targetObligationId: o.target_ref }] : [])),
  deliveries: deliveries.map((d) => ({ id: d.title, title: d.title, date: d.date, status: d.status, scope: d.scope, usable: true, confirmed: settled(d.title) })),
  acceptances: acceptances.map((a) => ({ id: a.title, title: a.title, date: a.date, decision: a.decision, usable: true, confirmed: a.decision === "accepted" })),
  lines: INVOICE_LINES.map(([number, date, description, amount]) => ({ id: number, invoiceNumber: number, invoiceDate: date, description, amountMinor: minor(amount), currency: "USD", invoiceStatus: "issued", excluded: false, unrelated: false })),
  links: LINKS.map(([ref, target]) => ({
    obligationId: ref, kind: deliveries.some((d) => d.title === target) ? "delivery" : acceptances.some((a) => a.title === target) ? "acceptance" : "invoice_line",
    targetId: target, status: ref === "CO-4" ? "suggested" : "confirmed", allocatedMinor: null,
  })),
};
export const result = reconcile(input);

const acceptanceFor = (ref: string) => acceptances.find((a) => a.title === `${ref} acceptance`);
const linesFor = (ref: string) => LINKS.filter(([r, target]) => r === ref && /^(INV|CN)-/.test(target)).map(([, target]) => {
  const [number, date, description, amount] = INVOICE_LINES.find(([n]) => n === target)!;
  return { number, date: formatDate(date), description, amount: dollars(minor(amount)) };
});

export type ShowcaseRow = { ref: string; name: string; agreed: string; accepted: string | null; invoiced: string; left: string; missed: boolean };
export const rows: ShowcaseRow[] = result.positions.map((p) => ({
  ref: p.ref, name: p.description.replace(", as changed by", " with"), agreed: dollars(p.expectedMinor ?? 0),
  accepted: acceptanceFor(p.ref)?.date?.slice(0, 10) ? formatDate(acceptanceFor(p.ref)!.date!).replace(/ \d{4}$/, "") : null,
  invoiced: dollars(p.invoicedMinor), left: dollars(p.remainingMinor ?? 0), missed: p.state === "discrepancy",
}));

export type ShowcaseFinding = {
  ref: string; title: string; kind: string; expected: string; invoiced: string; difference: string;
  contract: { file: string; clause: string | null; quote: string };
  acceptance: { file: string; by: string; date: string; quote: string };
  lines: { number: string; date: string; description: string; amount: string }[];
};
const KIND = { missing_milestone_invoice: "Accepted milestone", unbilled_amendment: "Accepted change order", underbilled: "Underbilled milestone" } as const;
export const findings: ShowcaseFinding[] = result.findings.filter((f) => f.type in KIND).sort((a, b) => b.differenceMinor! - a.differenceMinor!).map((f) => {
  const o = obligations.find((x) => x.ref === f.obligationId)!;
  const a = acceptanceFor(o.ref)!;
  return {
    ref: o.ref, title: f.title, kind: KIND[f.type as keyof typeof KIND], expected: dollars(f.expectedMinor!), invoiced: dollars(f.invoicedMinor!), difference: dollars(f.differenceMinor!),
    contract: { file: o.filename, clause: o.clause, quote: o.quote! },
    acceptance: { file: "07-acceptance-correspondence.txt", by: a.accepted_by!, date: formatDate(a.date!), quote: a.quote! },
    lines: linesFor(o.ref),
  };
});

export const clauses = CONTRACTS["01-statement-of-work.pdf"]!.obligations.map((o) => ({ ref: o.ref, clause: o.clause!, name: o.description, quote: o.quote!, amount: dollars(minor(o.amount!)) }));
export const totals = {
  contracted: dollars(result.summary.contractedMinor), invoiced: dollars(result.summary.invoicedMinor),
  missed: dollars(result.summary.discrepancyMinor), pending: dollars(result.summary.notYetInvoiceableMinor),
};
export const uncounted = { ref: "CO-4", amount: dollars(minor(obligations.find((o) => o.ref === "CO-4")!.amount!)), quote: acceptances.find((a) => a.title === "CO-4 response")!.quote!, exportQuote: deliveries.find((d) => d.scope === "possibly_out_of_scope")!.quote! };
