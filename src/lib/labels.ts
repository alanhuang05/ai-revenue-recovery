import type {
  AcceptanceDecision, BillingTrigger, ChangeType, CoverageStatus, DeliveryStatus, DocumentCategory,
  ExecutionStatus, FindingType, InvoiceStatus, ReviewStatus, ScopeAssessment,
} from "./types";

export const CATEGORY_LABEL: Record<DocumentCategory, string> = {
  contract: "Original contract or statement of work",
  amendment: "Amendment or change order",
  delivery: "Delivery evidence",
  acceptance: "Acceptance or approval evidence",
  invoice_export: "Invoice export",
  other: "Other supporting document",
};
export const FINDING_LABEL: Record<FindingType, string> = {
  missing_milestone_invoice: "Missed milestone invoice",
  unbilled_amendment: "Unbilled approved amendment",
  underbilled: "Underbilled obligation",
  scope_exposure: "Scope exposure",
  insufficient_evidence: "Insufficient evidence",
};
export const REVIEW_LABEL: Record<ReviewStatus, string> = {
  needs_review: "Needs review",
  confirmed: "Confirmed",
  dismissed: "Dismissed",
  deferred: "Deferred",
  resolved: "Resolved",
};
export const TRIGGER_LABEL: Record<BillingTrigger, string> = {
  acceptance: "Customer acceptance",
  delivery: "Delivery completed",
  date: "Calendar date",
  execution: "Agreement executed",
  unknown: "Not established",
};
export const EXECUTION_LABEL: Record<ExecutionStatus, string> = {
  unknown: "Not confirmed",
  executed: "Executed",
  not_executed: "Not executed",
};
export const CHANGE_LABEL: Record<ChangeType, string> = {
  adds: "Adds a new obligation",
  replaces: "Replaces an earlier obligation",
  modifies: "Changes the amount of an earlier obligation",
  unclear: "Unclear, needs review",
};
export const DECISION_LABEL: Record<AcceptanceDecision, string> = {
  accepted: "Accepted",
  conditional: "Conditional",
  rejected: "Rejected by customer",
  ambiguous: "Ambiguous",
};
export const DELIVERY_LABEL: Record<DeliveryStatus, string> = {
  completed: "Completed",
  in_progress: "In progress",
  unknown: "Status unknown",
};
export const SCOPE_LABEL: Record<ScopeAssessment, string> = {
  in_scope: "In scope",
  possibly_out_of_scope: "Possibly out of scope",
  unknown: "Scope not assessed",
};
export const INVOICE_STATUS_LABEL: Record<InvoiceStatus, string> = {
  draft: "Draft",
  issued: "Issued",
  paid: "Paid",
  void: "Void",
  unknown: "Unknown",
};
export const COVERAGE_LABEL: Record<CoverageStatus, string> = {
  unknown: "Not stated",
  partial: "Known to be incomplete",
  complete: "Attested complete",
};
