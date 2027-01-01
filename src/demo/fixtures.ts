/** Prepared extraction output for the files in demo/acme. Validated by the same schemas and quotation checks as live output. */
import type { ContractExtraction, EvidenceExtraction } from "@/server/extraction/schemas";

const milestone = (ref: string, clause: string, name: string, amount: string, due: string, basis: string, target: string): ContractExtraction["obligations"][number] => ({
  ref, description: name, trigger: "acceptance", condition: `Written acceptance of ${basis}`, amount, currency: "USD", due_date: due, clause,
  quote: `Milestone ${ref}, ${name}. Fee: $${amount.replace(/\B(?=(\d{3})+\.)/g, ",")}. Billable on the Customer's written acceptance of ${basis}. Target date: ${target}.`,
  change_type: null, target_ref: null, note: null,
});
const SIGNED = "Both signature lines show a name and date.";

export const CONTRACTS: Record<string, ContractExtraction> = {
  "01-statement-of-work.pdf": {
    title: "Statement of Work SOW-2026-014", effective_date: "2026-02-02", execution_observation: SIGNED,
    obligations: [
      milestone("M1", "4.1", "Discovery and Solution Design", "15000.00", "2026-02-27", "the solution design document", "27 February 2026"),
      milestone("M2", "4.2", "UX and Interface Design", "20000.00", "2026-03-27", "the design system and clickable prototype", "27 March 2026"),
      milestone("M3", "4.3", "Core Portal Build", "30000.00", "2026-06-12", "the account, order and invoice modules", "12 June 2026"),
      milestone("M4", "4.4", "ERP and Billing Integrations", "15000.00", "2026-07-17", "the order and invoice integrations", "17 July 2026"),
      milestone("M5", "4.5", "User Acceptance Testing and Go-Live", "15000.00", "2026-08-21", "the production release", "21 August 2026"),
      milestone("M6", "4.6", "Hypercare Completion", "5000.00", "2026-12-15", "the hypercare closing report", "15 December 2026"),
    ],
  },
  "02-change-order-1.docx": {
    title: "Change Order CO-1", effective_date: "2026-04-17", execution_observation: SIGNED,
    obligations: [{
      ref: "CO-1", description: "Multi-entity account switching, added to M3", trigger: "acceptance", condition: "Billable with Milestone M3, on written acceptance of that milestone",
      amount: "7000.00", currency: "USD", due_date: null, clause: null,
      quote: "The Milestone M3 fee increases by $7,000.00, from $30,000.00 to $37,000.00, to include multi-entity account switching.",
      change_type: "modifies", target_ref: "M3", note: null,
    }],
  },
  "03-change-order-2.docx": {
    title: "Change Order CO-2", effective_date: "2026-06-08", execution_observation: SIGNED,
    obligations: [{
      ref: "CO-2", description: "Single sign-on", trigger: "acceptance", condition: "Written acceptance of the single sign-on work",
      amount: "6000.00", currency: "USD", due_date: null, clause: null,
      quote: "The fixed fee is $6,000.00, billable on the Customer's written acceptance of the single sign-on work.",
      change_type: "adds", target_ref: null, note: null,
    }],
  },
  "04-change-order-3.docx": {
    title: "Change Order CO-3", effective_date: "2026-05-08", execution_observation: SIGNED,
    obligations: [{
      ref: "CO-3", description: "Legacy data migration", trigger: "acceptance", condition: "Written acceptance of the migrated data",
      amount: "5000.00", currency: "USD", due_date: null, clause: null,
      quote: "The fixed fee is $5,000.00, billable on the Customer's written acceptance of the migrated data.",
      change_type: "adds", target_ref: null, note: null,
    }],
  },
  "05-change-order-4.docx": {
    title: "Change Order CO-4", effective_date: null, execution_observation: "Both signature lines and dates are blank.",
    obligations: [{
      ref: "CO-4", description: "Accessibility audit", trigger: "acceptance", condition: "Written acceptance of the audit report",
      amount: "4500.00", currency: "USD", due_date: null, clause: null,
      quote: "The fixed fee is $4,500.00, billable on the Customer's written acceptance of the audit report.",
      change_type: "adds", target_ref: null, note: "The signature lines are blank. Confirm whether this change order was ever executed.",
    }],
  },
};

type Delivery = EvidenceExtraction["delivery"][number];
type Acceptance = EvidenceExtraction["acceptance"][number];
const delivered = (title: string, date: string, quote: string, extra: Partial<Delivery> = {}): Delivery =>
  ({ title, date, status: "completed", scope: "in_scope", clause: null, quote, ...extra });
const accepted = (title: string, date: string, quote: string, extra: Partial<Acceptance> = {}): Acceptance =>
  ({ title, date, decision: "accepted", accepted_by: "Dana Whitlock", clause: null, quote, ...extra });

export const EVIDENCE: Record<string, EvidenceExtraction> = {
  "06-delivery-log.txt": {
    delivery: [
      delivered("M1 delivered", "2026-02-20", "M1 completed. Solution design document v1.2 delivered to Acme."),
      delivered("M2 delivered", "2026-03-23", "M2 completed. Design system and clickable prototype delivered to Acme."),
      delivered("M3 delivered", "2026-06-05", "M3 completed. Account, order and invoice modules deployed to staging, including the multi-entity account switching added by CO-1."),
      delivered("CO-3 delivered", "2026-06-12", "CO-3 completed. Migration of 41,000 legacy customer records finished and reconciled."),
      delivered("M4 delivered", "2026-07-10", "M4 completed. ERP order sync and billing integration deployed to staging and handed over for review."),
      delivered("CO-2 delivered", "2026-07-24", "CO-2 completed. Single sign-on through Acme's identity provider deployed to staging."),
      delivered("Custom sales analytics export", "2026-08-07", "Built a custom sales analytics export for Acme's regional sales managers after a verbal request in the weekly stand-up. About 42 hours. No change order was raised.", { scope: "possibly_out_of_scope" }),
      delivered("M5 delivered", "2026-08-17", "M5 completed. User acceptance testing closed and the production release is live."),
      delivered("CO-4 preparation", "2026-09-04", "CO-4 preparation under way. Accessibility audit checklist drafted while we wait for Acme to approve the change order.", { status: "in_progress", scope: "unknown" }),
      delivered("M6 hypercare", "2026-09-25", "M6 under way. Hypercare support in progress. The closing report is planned for December.", { status: "in_progress" }),
    ],
    acceptance: [],
  },
  "07-acceptance-correspondence.txt": {
    delivery: [],
    acceptance: [
      accepted("M1 acceptance", "2026-02-27", "We accept Milestone M1, Discovery and Solution Design, as complete."),
      accepted("M2 acceptance", "2026-03-27", "Milestone M2, UX and Interface Design, is accepted."),
      accepted("M3 acceptance", "2026-06-12", "We accept Milestone M3, Core Portal Build, including the account switching covered by CO-1."),
      accepted("CO-3 acceptance", "2026-06-19", "The data migration under change order CO-3 is accepted. Record counts match our legacy system."),
      accepted("M4 acceptance", "2026-07-17", "Confirming our acceptance of Milestone M4, ERP and Billing Integrations. Orders and invoices are syncing correctly."),
      accepted("CO-2 acceptance", "2026-07-31", "We accept the single sign-on work delivered under change order CO-2."),
      accepted("M5 acceptance", "2026-08-21", "Milestone M5, User Acceptance Testing and Go-Live, is accepted."),
      accepted("CO-4 response", "2026-09-03", "The accessibility proposal looks good in principle. I still need to check the budget with procurement before we go ahead.", { decision: "ambiguous", accepted_by: "Marcus Oyelaran" }),
    ],
  },
};

/** Obligation reference, then the evidence title or invoice number it relates to. */
export const LINKS: [ref: string, target: string, rationale: string][] = [
  ...["M1", "M2", "M3", "M4", "M5", "CO-2", "CO-3"].flatMap((ref): [string, string, string][] => [
    [ref, `${ref} delivered`, `The delivery log names ${ref}.`],
    [ref, `${ref} acceptance`, `The customer's message names ${ref}.`],
  ]),
  ["M6", "M6 hypercare", "The delivery log names M6."],
  ["CO-4", "CO-4 preparation", "The delivery log names CO-4."],
  ["CO-4", "CO-4 response", "The customer's message concerns the CO-4 proposal."],
  ["M1", "INV-2041", "The invoice line names M1."],
  ["M2", "INV-2048", "The invoice line names M2."],
  ["M3", "INV-2055", "First instalment of M3."],
  ["M3", "INV-2063", "Final instalment of M3, including the CO-1 increase."],
  ["M3", "CN-0007", "Credit against the final M3 invoice."],
  ["CO-3", "INV-2066", "The invoice line names CO-3."],
  ["M5", "INV-2079", "The invoice line names M5."],
];
