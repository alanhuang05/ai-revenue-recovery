export const DOCUMENT_CATEGORIES = ["contract", "amendment", "delivery", "acceptance", "invoice_export", "other"] as const;
export type DocumentCategory = (typeof DOCUMENT_CATEGORIES)[number];

export const TRIGGERS = ["acceptance", "delivery", "date", "execution", "unknown"] as const;
export type BillingTrigger = (typeof TRIGGERS)[number];

export const EXECUTION_STATUSES = ["unknown", "executed", "not_executed"] as const;
export type ExecutionStatus = (typeof EXECUTION_STATUSES)[number];

export const CHANGE_TYPES = ["adds", "replaces", "modifies", "unclear"] as const;
export type ChangeType = (typeof CHANGE_TYPES)[number];

export const RECORD_REVIEW = ["needs_review", "confirmed", "rejected"] as const;
export type RecordReview = (typeof RECORD_REVIEW)[number];

export const DELIVERY_STATUSES = ["completed", "in_progress", "unknown"] as const;
export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number];

export const SCOPE_ASSESSMENTS = ["in_scope", "possibly_out_of_scope", "unknown"] as const;
export type ScopeAssessment = (typeof SCOPE_ASSESSMENTS)[number];

export const ACCEPTANCE_DECISIONS = ["accepted", "conditional", "rejected", "ambiguous"] as const;
export type AcceptanceDecision = (typeof ACCEPTANCE_DECISIONS)[number];

export const INVOICE_STATUSES = ["draft", "issued", "paid", "void", "unknown"] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

export const COVERAGE_STATUSES = ["unknown", "partial", "complete"] as const;
export type CoverageStatus = (typeof COVERAGE_STATUSES)[number];

export const LINK_STATUSES = ["suggested", "confirmed", "rejected"] as const;
export type LinkStatus = (typeof LINK_STATUSES)[number];

export const FINDING_TYPES = [
  "missing_milestone_invoice",
  "unbilled_amendment",
  "underbilled",
  "scope_exposure",
  "insufficient_evidence",
] as const;
export type FindingType = (typeof FINDING_TYPES)[number];

/** Only these types represent a calculated amount of missed billing. */
export const MONETARY_TYPES: readonly FindingType[] = ["missing_milestone_invoice", "unbilled_amendment", "underbilled"];

export const REVIEW_STATUSES = ["needs_review", "confirmed", "dismissed", "deferred", "resolved"] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];
