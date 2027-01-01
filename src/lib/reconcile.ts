import { daysBetween, formatDate } from "./dates";
import { formatMoney, sumMinor } from "./money";
import type {
  AcceptanceDecision, BillingTrigger, ChangeType, CoverageStatus, DeliveryStatus, ExecutionStatus,
  FindingType, InvoiceStatus, LinkStatus, RecordReview, ScopeAssessment,
} from "./types";

/* ---------- Input ---------- */

export type RVersion = { id: string; label: string; isAmendment: boolean; executionStatus: ExecutionStatus; effectiveDate: string | null };
export type RObligation = {
  id: string; ref: string; description: string; versionId: string; trigger: BillingTrigger;
  amountMinor: number | null; currency: string | null; dueDate: string | null; reviewStatus: RecordReview;
};
export type RAmendment = { obligationId: string; changeType: ChangeType; targetObligationId: string | null };
/** `usable` is false when a quotation could not be verified and no person has confirmed the record. */
export type RDelivery = { id: string; title: string; date: string | null; status: DeliveryStatus; scope: ScopeAssessment; usable: boolean; confirmed: boolean };
export type RAcceptance = { id: string; title: string; date: string | null; decision: AcceptanceDecision; usable: boolean; confirmed: boolean };
export type RLine = {
  id: string; invoiceNumber: string; invoiceDate: string; description: string; amountMinor: number; currency: string;
  invoiceStatus: InvoiceStatus; excluded: boolean; unrelated: boolean;
};
export type RLink = { obligationId: string; kind: "delivery" | "acceptance" | "invoice_line"; targetId: string; status: LinkStatus; allocatedMinor: number | null };
export type RCoverage = { status: CoverageStatus; start: string | null; end: string | null; importCount: number; unresolvedImports: number };

export type ReconcileInput = {
  currency: string;
  periodStart: string;
  periodEnd: string;
  coverage: RCoverage;
  versions: RVersion[];
  obligations: RObligation[];
  amendments: RAmendment[];
  deliveries: RDelivery[];
  acceptances: RAcceptance[];
  lines: RLine[];
  links: RLink[];
};

/* ---------- Output ---------- */

export type PositionState = "billed" | "overbilled" | "discrepancy" | "needs_evidence" | "not_yet_invoiceable";
export type Position = {
  obligationId: string; ref: string; description: string; isAmendment: boolean;
  expectedMinor: number | null; invoicedMinor: number; remainingMinor: number | null; state: PositionState; note: string;
};
export type Citation = {
  role: string; sourceType: "obligation" | "delivery" | "acceptance" | "invoice_line"; sourceId: string;
  /** Whether a person confirmed the link to this obligation. */
  linkConfirmed?: boolean;
  /** For an invoice line, the part allocated to this obligation. */
  minor?: number;
};
export type FindingDraft = {
  /** One per underlying discrepancy. Prevents the same money being reported under two types. */
  key: string;
  type: FindingType;
  obligationId: string | null;
  deliveryId: string | null;
  title: string;
  summary: string;
  expectedMinor: number | null;
  invoicedMinor: number | null;
  /** For monetary types, the calculated difference. For insufficient evidence, the amount at issue, excluded from totals. */
  differenceMinor: number | null;
  eligibility: "satisfied" | "not_established" | "not_applicable";
  evidenceStatus: "confirmed" | "unconfirmed" | "insufficient";
  logic: string[];
  missing: string[];
  alternatives: string[];
  recommendedAction: string;
  citations: Citation[];
};
export type ReconcileSummary = {
  contractedMinor: number; invoicedMinor: number; allocatedMinor: number; unallocatedMinor: number;
  discrepancyMinor: number; needsEvidenceMinor: number; notYetInvoiceableMinor: number; overbilledMinor: number;
};
export type ReconcileResult = { positions: Position[]; findings: FindingDraft[]; summary: ReconcileSummary; limitations: string[] };

/* ---------- Amendments ---------- */

type AmendmentPlan = {
  /** Obligations that are billed in their own right after amendments are applied. */
  effective: RObligation[];
  /** Maps any obligation to the one that now carries its billing. */
  carrier: (obligationId: string) => string;
  deltas: Map<string, RObligation[]>;
  supersedes: Map<string, RObligation[]>;
  /** Amendments with no financial effect yet, and why. */
  held: Map<string, string>;
  /** Amendments a person marked as not executed. */
  declined: Set<string>;
  /** Reasons an otherwise effective obligation cannot be relied on. */
  blocked: Map<string, string[]>;
};

function planAmendments(input: ReconcileInput): AmendmentPlan {
  const versions = new Map(input.versions.map((v) => [v.id, v]));
  const active = new Map(input.obligations.filter((o) => o.reviewStatus !== "rejected").map((o) => [o.id, o]));
  const change = new Map(input.amendments.map((a) => [a.obligationId, a]));
  const held = new Map<string, string>();
  const declined = new Set<string>();
  const edges = new Map<string, { type: "replaces" | "modifies"; target: string }>();

  for (const o of active.values()) {
    const version = versions.get(o.versionId);
    if (!version?.isAmendment) continue;
    const rule = change.get(o.id);
    if (version.executionStatus === "not_executed") declined.add(o.id);
    else if (version.executionStatus === "unknown") held.set(o.id, `No one has confirmed that ${version.label} was executed.`);
    else if (o.reviewStatus !== "confirmed") held.set(o.id, `The extracted terms of ${o.ref} have not been confirmed by a reviewer.`);
    else if (!rule || rule.changeType === "unclear") held.set(o.id, `It is unclear whether ${o.ref} adds to or changes an existing obligation.`);
    else if (rule.changeType !== "adds") {
      if (!rule.targetObligationId || rule.targetObligationId === o.id || !active.has(rule.targetObligationId)) {
        held.set(o.id, `${o.ref} changes an earlier obligation, but that obligation has not been identified.`);
      } else edges.set(o.id, { type: rule.changeType, target: rule.targetObligationId });
    }
  }

  // Two changes that compete for one obligation have no clear precedence once either replaces it.
  const byTarget = Map.groupBy(edges, ([, edge]) => edge.target);
  for (const group of byTarget.values()) {
    if (group.length > 1 && group.some(([, edge]) => edge.type === "replaces")) {
      for (const [id] of group) held.set(id, "More than one amendment changes the same obligation and their order of precedence is unclear.");
    }
  }
  for (const id of edges.keys()) {
    const seen = new Set<string>();
    let cursor: string | undefined = id;
    while (cursor && edges.has(cursor)) {
      if (seen.has(cursor)) { held.set(id, "These amendments refer to each other, so precedence cannot be established."); break; }
      seen.add(cursor);
      cursor = edges.get(cursor)!.target;
    }
  }
  // A change to something that is itself on hold is also on hold.
  for (let changed = true; changed; ) {
    changed = false;
    for (const [id, edge] of edges) {
      if (held.has(id)) continue;
      if (held.has(edge.target) || declined.has(edge.target)) {
        held.set(id, `${active.get(id)!.ref} changes an amendment that is not itself established.`);
        changed = true;
      }
    }
  }

  const carrierOf = new Map<string, string>();
  const deltas = new Map<string, RObligation[]>();
  const supersedes = new Map<string, RObligation[]>();
  for (const [id, edge] of edges) {
    if (held.has(id)) continue;
    if (edge.type === "replaces") {
      carrierOf.set(edge.target, id);
      supersedes.set(id, [...(supersedes.get(id) ?? []), active.get(edge.target)!]);
    } else {
      carrierOf.set(id, edge.target);
      deltas.set(edge.target, [...(deltas.get(edge.target) ?? []), active.get(id)!]);
    }
  }
  const carrier = (id: string) => {
    let current = id;
    for (let hops = 0; carrierOf.has(current) && hops <= active.size; hops += 1) current = carrierOf.get(current)!;
    return current;
  };
  const blocked = new Map<string, string[]>();
  for (const id of held.keys()) {
    const target = change.get(id)?.targetObligationId;
    if (!target || !active.has(target)) continue;
    const key = carrier(target);
    blocked.set(key, [...(blocked.get(key) ?? []), `${active.get(id)!.ref} may change these terms, but its effect is not established.`]);
  }
  const effective = [...active.values()].filter((o) => !held.has(o.id) && !declined.has(o.id) && carrier(o.id) === o.id);
  return { effective, carrier, deltas, supersedes, held, declined, blocked };
}

/* ---------- Invoice allocation ---------- */

/** Draft and void invoices have not been billed. Excluded lines were marked as repeats by a person. */
export function isCountable(line: RLine, currency: string): boolean {
  return !line.excluded && line.currency === currency && line.invoiceStatus !== "draft" && line.invoiceStatus !== "void";
}

type Allocation = { byObligation: Map<string, { line: RLine; minor: number }[]>; ambiguous: Map<string, string[]>;
  /** What each allocated line still has left to explain. Zero when the whole line is allocated. */
  remainder: Map<string, number>;
};

function allocateLines(input: ReconcileInput, plan: AmendmentPlan): Allocation {
  const effectiveIds = new Set(plan.effective.map((o) => o.id));
  const byObligation: Allocation["byObligation"] = new Map();
  const ambiguous: Allocation["ambiguous"] = new Map();
  const remainder: Allocation["remainder"] = new Map();
  const links = Map.groupBy(input.links.filter((l) => l.kind === "invoice_line" && l.status !== "rejected"), (l) => l.targetId);
  for (const line of input.lines) {
    if (!isCountable(line, input.currency)) continue;
    const shares = new Map<string, number | null>();
    for (const link of links.get(line.id) ?? []) {
      const id = plan.carrier(link.obligationId);
      if (!effectiveIds.has(id)) continue;
      const previous = shares.get(id);
      if (previous === undefined) shares.set(id, link.allocatedMinor);
      else shares.set(id, previous === null || link.allocatedMinor === null ? null : previous + link.allocatedMinor);
    }
    if (!shares.size) continue;
    const total = sumMinor([...shares.values()].map((v) => v ?? 0));
    const incomplete = shares.size > 1 && [...shares.values()].some((v) => v === null);
    const wrongSign = [...shares.values()].some((v) => v !== null && v !== 0 && Math.sign(v) !== Math.sign(line.amountMinor));
    if (incomplete || wrongSign || Math.abs(total) > Math.abs(line.amountMinor)) {
      for (const id of shares.keys()) {
        ambiguous.set(id, [...(ambiguous.get(id) ?? []), `A line on invoice ${line.invoiceNumber} is linked to several obligations without a valid split.`]);
      }
      continue;
    }
    remainder.set(line.id, [...shares.values()].includes(null) ? 0 : line.amountMinor - total);
    for (const [id, minor] of shares) {
      byObligation.set(id, [...(byObligation.get(id) ?? []), { line, minor: minor ?? line.amountMinor }]);
    }
  }
  return { byObligation, ambiguous, remainder };
}

/* ---------- Billing conditions ---------- */

type Condition = {
  state: "satisfied" | "not_yet" | "unclear";
  date: string | null;
  reason: string;
  missing: string[];
  confirmed: boolean;
  citations: Citation[];
};

function checkCondition(input: ReconcileInput, obligation: RObligation, sourceIds: Set<string>, version: RVersion): Condition {
  const { periodEnd } = input;
  const linkedTo = (kind: RLink["kind"]) => input.links.filter((l) => l.kind === kind && l.status !== "rejected" && sourceIds.has(l.obligationId));
  const linkConfirmed = (kind: RLink["kind"], id: string) => linkedTo(kind).some((l) => l.targetId === id && l.status === "confirmed");
  const deliveries = input.deliveries.filter((d) => linkedTo("delivery").some((l) => l.targetId === d.id));
  const acceptances = input.acceptances.filter((a) => linkedTo("acceptance").some((l) => l.targetId === a.id));
  const citations: Citation[] = [
    ...deliveries.map((d): Citation => ({ role: "Delivery evidence", sourceType: "delivery", sourceId: d.id, linkConfirmed: linkConfirmed("delivery", d.id) })),
    ...acceptances.map((a): Citation => ({ role: "Acceptance evidence", sourceType: "acceptance", sourceId: a.id, linkConfirmed: linkConfirmed("acceptance", a.id) })),
  ];
  const result = (state: Condition["state"], reason: string, extra: Partial<Condition> = {}): Condition =>
    ({ state, reason, date: null, missing: [], confirmed: false, citations, ...extra });
  const overdue = obligation.dueDate !== null && obligation.dueDate <= periodEnd;
  const unverified = "A linked record has a quotation that could not be found in its source document and has not been confirmed by a reviewer.";

  switch (obligation.trigger) {
    case "date":
      if (!obligation.dueDate) return result("unclear", "Billing depends on a date that is not stated.", { missing: ["The contractual billing date."] });
      return obligation.dueDate <= periodEnd
        ? result("satisfied", `The billing date ${formatDate(obligation.dueDate)} has passed.`, { date: obligation.dueDate, confirmed: true })
        : result("not_yet", `The billing date ${formatDate(obligation.dueDate)} is after the assessment period.`);
    case "execution":
      // The missing confirmation is listed once, with the other blockers.
      if (version.executionStatus !== "executed") return result("unclear", `This amount is billable on signature, and no one has confirmed that ${version.label} was executed.`);
      if (version.effectiveDate && version.effectiveDate > periodEnd) return result("not_yet", "The agreement takes effect after the assessment period.");
      return result("satisfied", `${version.label} is confirmed as executed.`, { date: version.effectiveDate, confirmed: true });
    case "unknown":
      return result("unclear", "The contractual billing trigger has not been established.", { missing: ["The event that makes this amount billable."] });
    case "delivery": {
      const done = deliveries.filter((d) => d.status === "completed" && d.usable);
      const inPeriod = done.filter((d) => !d.date || d.date <= periodEnd);
      const best = inPeriod.find((d) => d.date) ?? inPeriod[0];
      if (best) {
        return result("satisfied", `Delivery is recorded as completed on ${formatDate(best.date)}.`, {
          date: best.date, confirmed: best.confirmed && linkConfirmed("delivery", best.id),
        });
      }
      if (done.length) return result("not_yet", "Delivery was completed after the assessment period.");
      if (deliveries.some((d) => !d.usable)) return result("unclear", "The delivery evidence is not verified.", { missing: [unverified] });
      if (deliveries.some((d) => d.status === "unknown") || overdue) return result("unclear", "Completion of this work is not established.", { missing: ["A dated record that the work was completed."] });
      return result("not_yet", "No completed delivery is recorded.");
    }
    case "acceptance": {
      const usable = acceptances.filter((a) => a.usable);
      const accepted = usable.filter((a) => a.decision === "accepted");
      const inPeriod = accepted.filter((a) => !a.date || a.date <= periodEnd);
      const best = inPeriod.find((a) => a.date) ?? inPeriod[0];
      if (best) {
        const laterRejection = usable.find((a) => a.decision === "rejected" && (!a.date || !best.date || (a.date >= best.date && a.date <= periodEnd)));
        if (laterRejection) return result("unclear", "The customer both accepted and rejected this work.", { missing: ["The customer's final acceptance decision."] });
        return result("satisfied", `Customer acceptance is recorded on ${formatDate(best.date)}.`, {
          date: best.date, confirmed: best.confirmed && linkConfirmed("acceptance", best.id),
        });
      }
      if (accepted.length) return result("not_yet", "Customer acceptance is dated after the assessment period.");
      if (acceptances.some((a) => !a.usable)) return result("unclear", "The acceptance evidence is not verified.", { missing: [unverified] });
      if (usable.some((a) => a.decision === "ambiguous" || a.decision === "conditional")) {
        return result("unclear", "The customer's response does not clearly accept the work.", { missing: ["Unconditional written acceptance from the customer."] });
      }
      if (usable.some((a) => a.decision === "rejected")) return result("not_yet", "The customer rejected this work and no later acceptance is recorded.");
      if (deliveries.some((d) => d.status === "completed") || overdue) {
        return result("unclear", "The work appears due, but customer acceptance is not evidenced.", { missing: ["Written customer acceptance of this milestone."] });
      }
      return result("not_yet", "No acceptance or completed delivery is recorded.");
    }
  }
}

function coverageProblems(input: ReconcileInput, satisfiedOn: string | null): string[] {
  const { coverage } = input;
  const problems: string[] = [];
  if (coverage.importCount === 0) problems.push("No invoice export has been imported.");
  if (coverage.status !== "complete") {
    problems.push(coverage.status === "partial"
      ? "The invoice export is known to be incomplete, so an absent invoice may still have been issued."
      : "No one has attested that the invoice export is complete, so an absent invoice may still have been issued.");
  } else if (!coverage.start || !coverage.end) problems.push("The dates covered by the invoice export are not stated.");
  else if (satisfiedOn && satisfiedOn > coverage.end) problems.push(`The invoice export ends on ${formatDate(coverage.end)}, before this amount became billable.`);
  else if (satisfiedOn && satisfiedOn < coverage.start) problems.push(`The invoice export starts on ${formatDate(coverage.start)}, after this amount became billable.`);
  if (coverage.unresolvedImports > 0) problems.push("Some invoice rows failed to import and have not been dealt with.");
  return problems;
}

function mentions(text: string, ref: string): boolean {
  const escaped = ref.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^A-Za-z0-9])${escaped}($|[^A-Za-z0-9])`, "i").test(text);
}

/** Proposes links only where an invoice line names exactly one obligation reference. */
export function suggestReferenceLinks(
  lines: readonly { id: string; description: string }[],
  obligations: readonly { id: string; ref: string }[],
): { lineId: string; obligationId: string }[] {
  return lines.flatMap((line) => {
    const hits = obligations.filter((o) => mentions(line.description, o.ref));
    return hits.length === 1 ? [{ lineId: line.id, obligationId: hits[0]!.id }] : [];
  });
}

/* ---------- Engine ---------- */

export function reconcile(input: ReconcileInput): ReconcileResult {
  const { currency } = input;
  const money = (minor: number) => formatMoney(minor, currency);
  const versions = new Map(input.versions.map((v) => [v.id, v]));
  const byId = new Map(input.obligations.map((o) => [o.id, o]));
  const plan = planAmendments(input);
  const allocation = allocateLines(input, plan);
  const countable = input.lines.filter((l) => isCountable(l, currency));
  const invoiceLinks = input.links.filter((l) => l.kind === "invoice_line");
  const unexplained = (line: RLine) => allocation.remainder.get(line.id) ?? line.amountMinor;
  const openLines = countable.filter((line) => !line.unrelated && (!allocation.remainder.has(line.id) || unexplained(line) !== 0));
  const silent = input.versions.filter((v) => v.isAmendment && v.executionStatus === "executed" && !input.obligations.some((o) => o.versionId === v.id && o.reviewStatus !== "rejected"));
  const positions: Position[] = [];
  const findings: FindingDraft[] = [];

  for (const obligation of plan.effective) {
    const version = versions.get(obligation.versionId)!;
    const deltas = plan.deltas.get(obligation.id) ?? [];
    const superseded = plan.supersedes.get(obligation.id) ?? [];
    const sourceIds = new Set([obligation.id, ...input.obligations.filter((o) =>
      plan.carrier(o.id) === obligation.id && !deltas.includes(o)).map((o) => o.id)]);
    const allocated = allocation.byObligation.get(obligation.id) ?? [];
    const invoiced = sumMinor(allocated.map((a) => a.minor));
    const amounts = [obligation.amountMinor, ...deltas.map((d) => d.amountMinor)];
    const expected = amounts.includes(null) ? null : sumMinor(amounts as number[]);
    const condition = checkCondition(input, obligation, sourceIds, version);

    const blockers: string[] = [];
    if (version.executionStatus !== "executed") blockers.push(`No one has confirmed that ${version.label} was executed.`);
    if (obligation.reviewStatus !== "confirmed") blockers.push("The extracted terms have not been confirmed by a reviewer.");
    if (expected === null) blockers.push("The contractual amount is not established.");
    else if (expected < 0) blockers.push("Amendments reduce this obligation below zero.");
    for (const o of [obligation, ...deltas]) {
      if (o.currency !== currency) blockers.push(o.currency ? `${o.ref} is priced in ${o.currency}, but this project uses ${currency}.` : `The currency of ${o.ref} is not established.`);
    }
    blockers.push(...(plan.blocked.get(obligation.id) ?? []), ...(allocation.ambiguous.get(obligation.id) ?? []));

    const remaining = expected === null ? null : expected - invoiced;
    const position = (state: PositionState, note: string) => positions.push({
      obligationId: obligation.id, ref: obligation.ref, description: obligation.description + (deltas.length ? `, as changed by ${deltas.map((d) => d.ref).join(", ")}` : ""), isAmendment: version.isAmendment,
      expectedMinor: expected, invoicedMinor: invoiced, remainingMinor: remaining, state, note,
    });

    if (remaining !== null && remaining <= 0 && !allocation.ambiguous.has(obligation.id)) {
      position(remaining < 0 ? "overbilled" : "billed", remaining < 0 ? `Invoiced ${money(-remaining)} more than the contractual amount.` : "Invoiced in full.");
      continue;
    }
    if (condition.state === "not_yet") {
      position("not_yet_invoiceable", condition.reason);
      continue;
    }

    if (condition.state === "satisfied") {
      if (!condition.date) blockers.push("The date the billing condition was met is not stated, so invoice coverage cannot be checked.");
      blockers.push(...coverageProblems(input, condition.date));
      const candidates = openLines.filter((line) =>
        !invoiceLinks.some((l) => l.targetId === line.id && l.status === "rejected" && sourceIds.has(l.obligationId)) &&
        (unexplained(line) === remaining || unexplained(line) === expected || [...sourceIds].some((id) => mentions(line.description, byId.get(id)!.ref))));
      for (const line of candidates) {
        blockers.push(allocation.remainder.has(line.id)
          ? `${money(unexplained(line))} of a line on invoice ${line.invoiceNumber} is not allocated and may cover this obligation.`
          : `An unmatched line on invoice ${line.invoiceNumber} for ${money(line.amountMinor)} may cover this obligation.`);
      }
    }

    const citations: Citation[] = [
      { role: version.isAmendment ? "Amendment terms" : "Contract terms", sourceType: "obligation", sourceId: obligation.id },
      ...deltas.map((d): Citation => ({ role: "Amendment terms", sourceType: "obligation", sourceId: d.id })),
      ...superseded.map((s): Citation => ({ role: "Superseded terms", sourceType: "obligation", sourceId: s.id })),
      ...condition.citations,
      ...allocated.map((a): Citation => ({ role: "Invoice line", sourceType: "invoice_line", sourceId: a.line.id, minor: a.minor,
        linkConfirmed: invoiceLinks.some((l) => l.targetId === a.line.id && l.status === "confirmed" && plan.carrier(l.obligationId) === obligation.id) })),
    ];
    const logic = [
      ...(deltas.length
        ? [`${obligation.ref} starts at ${obligation.amountMinor === null ? "an unknown amount" : money(obligation.amountMinor)}. ${deltas.map((d) => `${d.ref} changes it by ${d.amountMinor === null ? "an unknown amount" : money(d.amountMinor)}`).join(", ")}.`]
        : []),
      ...superseded.map((s) => `${obligation.ref} replaces ${s.ref}. The earlier amount is not counted.`),
      expected === null ? "The expected amount is not established." : `Expected invoiceable amount: ${money(expected)}.`,
      condition.reason,
      allocated.length
        ? `${allocated.length} matching invoice ${allocated.length === 1 ? "line" : "lines"} net to ${money(invoiced)}: ${allocated.map((a) => `${a.line.invoiceNumber} ${money(a.minor)}`).join(", ")}.`
        : "No issued invoice line is matched to this obligation.",
    ];
    const common = {
      key: `obligation:${obligation.id}`, obligationId: obligation.id, deliveryId: null,
      expectedMinor: expected, invoicedMinor: invoiced, citations,
    };

    if (condition.state === "unclear" || blockers.length || expected === null || remaining === null) {
      position("needs_evidence", condition.state === "unclear" ? condition.reason : blockers[0]!);
      findings.push({
        ...common,
        type: "insufficient_evidence",
        title: `${obligation.ref}: cannot establish whether billing was missed`,
        summary: remaining === null
          ? "The amount, and therefore any shortfall, cannot be calculated from the evidence supplied."
          : `${money(remaining)} is not matched to an invoice, but the evidence does not support calling it missed billing.`,
        differenceMinor: remaining,
        eligibility: condition.state === "satisfied" ? "satisfied" : "not_established",
        evidenceStatus: "insufficient",
        logic,
        missing: [...condition.missing, ...blockers],
        alternatives: ["The amount may have been invoiced outside the supplied records, or may not be billable yet."],
        recommendedAction: "Resolve the missing items listed here, then run the reconciliation again.",
      });
      continue;
    }

    const difference = Math.min(remaining, expected);
    const type: FindingType = allocated.length ? "underbilled" : version.isAmendment ? "unbilled_amendment" : "missing_milestone_invoice";
    const alternatives: string[] = [];
    const credits = allocated.filter((a) => a.minor < 0);
    const drafts = input.lines.filter((l) => l.invoiceStatus === "draft" && !l.excluded &&
      invoiceLinks.some((k) => k.targetId === l.id && k.status !== "rejected" && plan.carrier(k.obligationId) === obligation.id));
    if (credits.length) alternatives.push(`Credits of ${money(sumMinor(credits.map((c) => c.minor)))} are included. If a credit was an agreed concession, the shortfall may be intentional.`);
    if (drafts.length) alternatives.push(`Draft invoice ${drafts.map((d) => d.invoiceNumber).join(", ")} covers this obligation but has not been issued.`);
    if (type === "underbilled") alternatives.push("An agreed discount or a further instalment may explain the shortfall.");
    else alternatives.push("The amount may have been billed under a different description, entity or system.");
    if (condition.date && input.coverage.end && daysBetween(condition.date, input.coverage.end) < 30) {
      alternatives.push("The billing condition was met less than 30 days before the export ends, so the invoice may simply not have been raised yet.");
    }
    if (openLines.length) alternatives.push(`${openLines.length} invoice ${openLines.length === 1 ? "line is" : "lines are"} not fully matched to an obligation.`);
    for (const v of silent) alternatives.push(`${v.label} is marked as executed but has no recorded terms, so it may change this amount.`);

    const linksConfirmed = allocated.every((a) => invoiceLinks.some((l) => l.targetId === a.line.id && l.status === "confirmed"));
    logic.push(`Difference: ${money(expected)} − ${money(invoiced)} = ${money(remaining)}.`);
    if (difference !== remaining) logic.push(`Credits exceed invoices, so the finding is limited to the contractual amount of ${money(difference)}.`);
    position("discrepancy", type === "underbilled" ? "Invoiced for less than the contractual amount." : "Billing condition met, no invoice found.");
    findings.push({
      ...common,
      type,
      title: type === "underbilled" ? `${obligation.ref}: invoiced ${money(difference)} below the contractual amount`
        : type === "unbilled_amendment" ? `${obligation.ref}: approved amendment not invoiced`
          : `${obligation.ref}: accepted milestone not invoiced`,
      summary: type === "underbilled"
        ? `${obligation.description} was billable at ${money(expected)}. Matching invoices net to ${money(invoiced)}.`
        : `${obligation.description} became billable for ${money(expected)} on ${formatDate(condition.date)}. No matching invoice appears in the supplied export.`,
      differenceMinor: difference,
      eligibility: "satisfied",
      evidenceStatus: condition.confirmed && linksConfirmed ? "confirmed" : "unconfirmed",
      logic,
      missing: [
        ...(condition.confirmed ? [] : ["A reviewer has not yet confirmed the evidence that the billing condition was met."]),
        ...(linksConfirmed ? [] : ["A reviewer has not yet confirmed every invoice match."]),
      ],
      alternatives,
      recommendedAction: type === "underbilled"
        ? "Check the original invoices and any agreed discount. If the shortfall is unintended, prepare a supplementary invoice."
        : "Check the accounting system for an invoice outside this export. If there is none, confirm the finding and prepare an invoice.",
    });
  }

  for (const [id, reason] of plan.held) {
    const obligation = byId.get(id)!;
    const rule = input.amendments.find((a) => a.obligationId === id);
    const target = rule?.targetObligationId ? byId.get(rule.targetObligationId) : undefined;
    const sources = new Set([id]);
    const evidence = checkCondition(input, obligation, sources, versions.get(obligation.versionId)!).citations;
    const atIssue = rule?.changeType === "replaces" && target
      ? (obligation.amountMinor === null || target.amountMinor === null ? null : obligation.amountMinor - target.amountMinor)
      : obligation.amountMinor;
    findings.push({
      key: `obligation:${id}`, type: "insufficient_evidence", obligationId: id, deliveryId: null,
      title: `${obligation.ref}: amendment status needs review`,
      summary: `${obligation.description} is documented in an amendment whose effect is not established. It is not included in contracted value or missed billing.`,
      expectedMinor: obligation.amountMinor, invoicedMinor: null, differenceMinor: atIssue,
      eligibility: "not_established", evidenceStatus: "insufficient",
      logic: [reason, "An amendment has no financial effect until its execution, terms and precedence are established."],
      missing: [reason],
      alternatives: ["The amendment may have been approved in a document that was not supplied, or it may never have been agreed."],
      recommendedAction: "Ask the account owner for the executed amendment. Then set its status and run the reconciliation again.",
      citations: [
        { role: "Amendment terms", sourceType: "obligation", sourceId: id },
        ...(target ? [{ role: "Terms it may change", sourceType: "obligation", sourceId: target.id } satisfies Citation] : []),
        ...evidence,
      ],
    });
  }

  for (const delivery of input.deliveries) {
    const linked = input.links.filter((l) => l.kind === "delivery" && l.targetId === delivery.id && l.status !== "rejected")
      .map((l) => l.obligationId).filter((id) => byId.get(id) && byId.get(id)!.reviewStatus !== "rejected");
    const onlyDeclined = linked.length > 0 && linked.every((id) => plan.declined.has(id));
    if (!onlyDeclined && !(linked.length === 0 && delivery.scope === "possibly_out_of_scope")) continue;
    findings.push({
      key: `scope:${delivery.id}`, type: "scope_exposure", obligationId: null, deliveryId: delivery.id,
      title: `Possible out-of-scope work: ${delivery.title}`,
      summary: "Delivery records describe work with no approved amendment or price. This is a commercial exposure, not missed billing.",
      expectedMinor: null, invoicedMinor: null, differenceMinor: null,
      eligibility: "not_applicable", evidenceStatus: delivery.confirmed ? "confirmed" : "unconfirmed",
      logic: [
        onlyDeclined ? "The work is linked only to an amendment marked as not executed." : "The work is flagged as possibly outside the contract and is not linked to any obligation.",
        "No approved price exists, so no amount is calculated and nothing is added to missed billing.",
      ],
      missing: ["An executed amendment or other written approval with a price."],
      alternatives: ["The work may fall within the original scope, or may have been offered at no charge."],
      recommendedAction: "Discuss with the delivery lead whether to seek a change order, and agree scope before further work.",
      citations: [
        { role: "Delivery evidence", sourceType: "delivery", sourceId: delivery.id },
        ...linked.map((id): Citation => ({ role: "Amendment not executed", sourceType: "obligation", sourceId: id })),
      ],
    });
  }

  const remainingIn = (state: PositionState) => sumMinor(positions.filter((p) => p.state === state).map((p) => p.remainingMinor ?? 0));
  const invoicedMinor = sumMinor(countable.map((l) => l.amountMinor));
  const allocatedMinor = sumMinor(positions.map((p) => p.invoicedMinor));
  const summary: ReconcileSummary = {
    contractedMinor: sumMinor(positions.map((p) => p.expectedMinor ?? 0)),
    invoicedMinor,
    allocatedMinor,
    unallocatedMinor: invoicedMinor - allocatedMinor,
    discrepancyMinor: remainingIn("discrepancy"),
    needsEvidenceMinor: remainingIn("needs_evidence"),
    notYetInvoiceableMinor: remainingIn("not_yet_invoiceable"),
    overbilledMinor: -remainingIn("overbilled"),
  };
  return { positions, findings, summary, limitations: describeLimits(input, plan, openLines.length, silent.length) };
}

function describeLimits(input: ReconcileInput, plan: AmendmentPlan, openLineCount: number, silentCount: number): string[] {
  const { coverage, currency } = input;
  const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  const limits: string[] = [];
  if (coverage.importCount === 0) limits.push("No invoice export was imported. Nothing can be classified as missed billing.");
  else if (coverage.status === "complete") limits.push(`Invoice coverage from ${formatDate(coverage.start)} to ${formatDate(coverage.end)} rests on the operator's attestation. Quorent did not verify it against the accounting system.`);
  else limits.push("The invoice export is not attested as complete, so absent invoices are reported as insufficient evidence.");
  if (coverage.unresolvedImports) limits.push(`${count(coverage.unresolvedImports, "invoice import has", "invoice imports have")} failed rows that have not been dealt with.`);
  const unconfirmed = plan.effective.filter((o) => o.reviewStatus !== "confirmed").length;
  if (unconfirmed) limits.push(`${count(unconfirmed, "obligation has", "obligations have")} terms that a reviewer has not confirmed.`);
  if (plan.held.size) limits.push(`${count(plan.held.size, "amendment obligation is", "amendment obligations are")} excluded because approval, terms or precedence is not established.`);
  if (openLineCount) limits.push(`${count(openLineCount, "invoice line is", "invoice lines are")} not fully matched to an obligation.`);
  if (silentCount) limits.push(`${count(silentCount, "executed amendment has", "executed amendments have")} no recorded terms, so any change to the fees is not included.`);
  const foreign = input.lines.filter((l) => l.currency !== currency).length;
  if (foreign) limits.push(`${count(foreign, "invoice line", "invoice lines")} in another currency ${foreign === 1 ? "was" : "were"} excluded. No currency conversion is performed.`);
  limits.push("The assessment compares contractual amounts with invoices. It does not establish whether invoices were paid.");
  limits.push("Only the documents supplied were reviewed. Side agreements, emails and tax treatment outside them are not considered.");
  return limits;
}
