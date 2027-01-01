import { MONETARY_TYPES, type FindingType, type ReviewStatus } from "./types";

export const REVIEW_ACTIONS = ["confirm", "dismiss", "defer", "resolve", "reopen"] as const;
export type ReviewAction = (typeof REVIEW_ACTIONS)[number];

const TARGET: Record<ReviewAction, ReviewStatus> = {
  confirm: "confirmed",
  dismiss: "dismissed",
  defer: "deferred",
  resolve: "resolved",
  reopen: "needs_review",
};

const ALLOWED: Record<ReviewStatus, readonly ReviewAction[]> = {
  needs_review: ["confirm", "dismiss", "defer"],
  deferred: ["confirm", "dismiss", "reopen"],
  confirmed: ["resolve", "dismiss", "reopen"],
  dismissed: ["reopen"],
  resolved: ["reopen"],
};

export function isMonetary(type: FindingType): boolean {
  return MONETARY_TYPES.includes(type);
}

/** Money must be confirmed before it can be resolved. Evidence gaps and scope notes can be closed directly. */
export function availableActions(status: ReviewStatus, type: FindingType): ReviewAction[] {
  const actions = [...ALLOWED[status]];
  if (!isMonetary(type) && (status === "needs_review" || status === "deferred")) actions.push("resolve");
  return actions;
}

export function transition(status: ReviewStatus, action: ReviewAction, type: FindingType): ReviewStatus {
  if (!availableActions(status, type).includes(action)) {
    throw new Error(`Cannot ${action} a finding that is ${status.replace("_", " ")}`);
  }
  return TARGET[action];
}

export type TotalsInput = { type: FindingType; reviewStatus: ReviewStatus; differenceMinor: number | null; isCurrent: boolean };
export type FindingTotals = {
  potentialMinor: number;
  confirmedMinor: number;
  resolvedMinor: number;
  dismissedMinor: number;
  identifiedMinor: number;
  needsReview: number;
  reviewed: number;
  resolved: number;
};

/** The single definition of every headline amount. Only monetary finding types contribute. */
export function totalFindings(findings: readonly TotalsInput[]): FindingTotals {
  const totals: FindingTotals = {
    potentialMinor: 0, confirmedMinor: 0, resolvedMinor: 0, dismissedMinor: 0, identifiedMinor: 0,
    needsReview: 0, reviewed: 0, resolved: 0,
  };
  for (const finding of findings) {
    if (!finding.isCurrent) continue;
    if (finding.reviewStatus === "needs_review") totals.needsReview += 1;
    else totals.reviewed += 1;
    if (finding.reviewStatus === "resolved") totals.resolved += 1;
    if (!isMonetary(finding.type)) continue;
    const amount = finding.differenceMinor ?? 0;
    if (finding.reviewStatus === "confirmed") totals.confirmedMinor += amount;
    else if (finding.reviewStatus === "resolved") totals.resolvedMinor += amount;
    else if (finding.reviewStatus === "dismissed") totals.dismissedMinor += amount;
    else totals.potentialMinor += amount;
  }
  totals.identifiedMinor = totals.potentialMinor + totals.confirmedMinor + totals.resolvedMinor;
  return totals;
}
