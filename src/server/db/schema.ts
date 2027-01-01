import { sql } from "drizzle-orm";
import { check, index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import {
  ACCEPTANCE_DECISIONS, CHANGE_TYPES, COVERAGE_STATUSES, DELIVERY_STATUSES, DOCUMENT_CATEGORIES, EXECUTION_STATUSES,
  FINDING_TYPES, INVOICE_STATUSES, LINK_STATUSES, RECORD_REVIEW, REVIEW_STATUSES, SCOPE_ASSESSMENTS, TRIGGERS,
} from "@/lib/types";
import type { FindingBasis } from "@/lib/basis";
import type { ColumnMapping, ImportIssue } from "@/lib/invoice-csv";
import type { Position, ReconcileSummary } from "@/lib/reconcile";

const id = () => text("id").primaryKey().$defaultFn(() => crypto.randomUUID());
const createdAt = () => text("created_at").notNull().$defaultFn(() => new Date().toISOString());
const projectId = () => text("project_id").notNull().references(() => projects.id, { onDelete: "cascade" });
const documentId = () => text("document_id").references(() => documents.id, { onDelete: "cascade" });
/** Who produced a record: a live model, the demo fixture, a deterministic rule or a person. */
const source = () => text("source", { enum: ["llm", "fixture", "rule", "manual"] }).notNull();
/** Where a record came from in its document. */
const citation = () => ({
  documentId: documentId(),
  sectionId: text("section_id").references(() => documentSections.id, { onDelete: "set null" }),
  clause: text("clause"),
  quote: text("quote"),
  quoteVerified: integer("quote_verified", { mode: "boolean" }).notNull().default(false),
});

export const projects = sqliteTable("projects", {
  id: id(),
  customerName: text("customer_name").notNull(),
  name: text("name").notNull(),
  currency: text("currency").notNull(),
  contractValueMinor: integer("contract_value_minor").notNull(),
  periodStart: text("period_start").notNull(),
  periodEnd: text("period_end").notNull(),
  isDemo: integer("is_demo", { mode: "boolean" }).notNull().default(false),
  coverageStatus: text("coverage_status", { enum: COVERAGE_STATUSES }).notNull().default("unknown"),
  coverageStart: text("coverage_start"),
  coverageEnd: text("coverage_end"),
  coverageNote: text("coverage_note"),
  /** Changes whenever an input to reconciliation changes, so stale results can be flagged. */
  inputsVersion: integer("inputs_version").notNull().default(0),
  createdAt: createdAt(),
  updatedAt: text("updated_at").notNull().$defaultFn(() => new Date().toISOString()),
});

export const documents = sqliteTable("documents", {
  id: id(),
  projectId: projectId(),
  filename: text("filename").notNull(),
  category: text("category", { enum: DOCUMENT_CATEGORIES }).notNull(),
  extension: text("extension", { enum: ["pdf", "docx", "txt", "csv"] }).notNull(),
  sizeBytes: integer("size_bytes").notNull(),
  sha256: text("sha256").notNull(),
  storageKey: text("storage_key").notNull(),
  parseStatus: text("parse_status", { enum: ["pending", "parsed", "failed"] }).notNull().default("pending"),
  parseMessage: text("parse_message"),
  isFixture: integer("is_fixture", { mode: "boolean" }).notNull().default(false),
  createdAt: createdAt(),
}, (t) => [uniqueIndex("documents_project_hash").on(t.projectId, t.sha256)]);

export const documentSections = sqliteTable("document_sections", {
  id: id(),
  projectId: projectId(),
  documentId: documentId().notNull(),
  ordinal: integer("ordinal").notNull(),
  label: text("label").notNull(),
  text: text("text").notNull(),
}, (t) => [uniqueIndex("sections_order").on(t.documentId, t.ordinal)]);

export const contractVersions = sqliteTable("contract_versions", {
  id: id(),
  projectId: projectId(),
  documentId: documentId(),
  kind: text("kind", { enum: ["original", "amendment"] }).notNull(),
  label: text("label").notNull(),
  effectiveDate: text("effective_date"),
  executionStatus: text("execution_status", { enum: EXECUTION_STATUSES }).notNull().default("unknown"),
  /** What the document shows about signatures. Informational: it never sets executionStatus. */
  executionObservation: text("execution_observation"),
  executionNote: text("execution_note"),
  executionSetBy: text("execution_set_by"),
  executionSetAt: text("execution_set_at"),
  createdAt: createdAt(),
}, (t) => [uniqueIndex("versions_document").on(t.documentId), index("versions_project").on(t.projectId)]);

export const contractObligations = sqliteTable("contract_obligations", {
  id: id(),
  projectId: projectId(),
  versionId: text("version_id").notNull().references(() => contractVersions.id, { onDelete: "cascade" }),
  ref: text("ref").notNull(),
  description: text("description").notNull(),
  trigger: text("trigger", { enum: TRIGGERS }).notNull(),
  condition: text("condition").notNull().default(""),
  amountMinor: integer("amount_minor"),
  currency: text("currency"),
  dueDate: text("due_date"),
  ...citation(),
  reviewStatus: text("review_status", { enum: RECORD_REVIEW }).notNull().default("needs_review"),
  reviewNotes: text("review_notes"),
  edited: integer("edited", { mode: "boolean" }).notNull().default(false),
  source: source(),
  createdAt: createdAt(),
}, (t) => [uniqueIndex("obligations_ref").on(t.versionId, t.ref), index("obligations_project").on(t.projectId)]);

export const contractAmendments = sqliteTable("contract_amendments", {
  id: id(),
  projectId: projectId(),
  obligationId: text("obligation_id").notNull().references(() => contractObligations.id, { onDelete: "cascade" }),
  changeType: text("change_type", { enum: CHANGE_TYPES }).notNull(),
  targetObligationId: text("target_obligation_id").references(() => contractObligations.id, { onDelete: "set null" }),
  createdAt: createdAt(),
}, (t) => [uniqueIndex("amendments_obligation").on(t.obligationId)]);

export const deliveryEvidence = sqliteTable("delivery_evidence", {
  id: id(),
  projectId: projectId(),
  title: text("title").notNull(),
  date: text("date"),
  status: text("status", { enum: DELIVERY_STATUSES }).notNull(),
  scope: text("scope", { enum: SCOPE_ASSESSMENTS }).notNull(),
  ...citation(),
  reviewStatus: text("review_status", { enum: RECORD_REVIEW }).notNull().default("needs_review"),
  source: source(),
  createdAt: createdAt(),
}, (t) => [index("delivery_project").on(t.projectId)]);

export const acceptanceEvidence = sqliteTable("acceptance_evidence", {
  id: id(),
  projectId: projectId(),
  title: text("title").notNull(),
  date: text("date"),
  decision: text("decision", { enum: ACCEPTANCE_DECISIONS }).notNull(),
  acceptedBy: text("accepted_by"),
  ...citation(),
  reviewStatus: text("review_status", { enum: RECORD_REVIEW }).notNull().default("needs_review"),
  source: source(),
  createdAt: createdAt(),
}, (t) => [index("acceptance_project").on(t.projectId)]);

export const invoiceImports = sqliteTable("invoice_imports", {
  id: id(),
  projectId: projectId(),
  documentId: documentId().notNull(),
  mapping: text("mapping", { mode: "json" }).$type<ColumnMapping>().notNull(),
  status: text("status", { enum: ["complete", "incomplete", "failed"] }).notNull(),
  totalRows: integer("total_rows").notNull(),
  importedRows: integer("imported_rows").notNull(),
  duplicateRows: integer("duplicate_rows").notNull(),
  errorRows: integer("error_rows").notNull(),
  issues: text("issues", { mode: "json" }).$type<ImportIssue[]>().notNull(),
  /** Set when a person accepts that the failed rows do not matter, with a reason. */
  acknowledgedNote: text("acknowledged_note"),
  createdAt: createdAt(),
}, (t) => [uniqueIndex("imports_document").on(t.documentId)]);

export const invoices = sqliteTable("invoices", {
  id: id(),
  projectId: projectId(),
  importId: text("import_id").notNull().references(() => invoiceImports.id, { onDelete: "cascade" }),
  number: text("number").notNull(),
  numberKey: text("number_key").notNull(),
  invoiceDate: text("invoice_date").notNull(),
  currency: text("currency").notNull(),
  status: text("status", { enum: INVOICE_STATUSES }).notNull(),
  isCredit: integer("is_credit", { mode: "boolean" }).notNull().default(false),
  createdAt: createdAt(),
}, (t) => [uniqueIndex("invoices_number").on(t.projectId, t.numberKey)]);

export const invoiceLineItems = sqliteTable("invoice_line_items", {
  id: id(),
  projectId: projectId(),
  invoiceId: text("invoice_id").notNull().references(() => invoices.id, { onDelete: "cascade" }),
  documentId: documentId().notNull(),
  rowNumber: integer("row_number").notNull(),
  rawRow: text("raw_row").notNull(),
  description: text("description").notNull(),
  amountMinor: integer("amount_minor").notNull(),
  excluded: integer("excluded", { mode: "boolean" }).notNull().default(false),
  unrelated: integer("unrelated", { mode: "boolean" }).notNull().default(false),
  edited: integer("edited", { mode: "boolean" }).notNull().default(false),
}, (t) => [index("lines_project").on(t.projectId), index("lines_invoice").on(t.invoiceId)]);

export const evidenceLinks = sqliteTable("evidence_links", {
  id: id(),
  projectId: projectId(),
  obligationId: text("obligation_id").notNull().references(() => contractObligations.id, { onDelete: "cascade" }),
  deliveryId: text("delivery_id").references(() => deliveryEvidence.id, { onDelete: "cascade" }),
  acceptanceId: text("acceptance_id").references(() => acceptanceEvidence.id, { onDelete: "cascade" }),
  invoiceLineId: text("invoice_line_id").references(() => invoiceLineItems.id, { onDelete: "cascade" }),
  /** Portion of an invoice line billed against this obligation. Null means the whole line. */
  allocatedMinor: integer("allocated_minor"),
  status: text("status", { enum: LINK_STATUSES }).notNull().default("suggested"),
  rationale: text("rationale"),
  source: source(),
  createdAt: createdAt(),
}, (t) => [
  check("one_target", sql`(${t.deliveryId} is not null) + (${t.acceptanceId} is not null) + (${t.invoiceLineId} is not null) = 1`),
  uniqueIndex("links_delivery").on(t.obligationId, t.deliveryId),
  uniqueIndex("links_acceptance").on(t.obligationId, t.acceptanceId),
  uniqueIndex("links_line").on(t.obligationId, t.invoiceLineId),
  index("links_project").on(t.projectId),
]);

export type DocCategory = (typeof DOCUMENT_CATEGORIES)[number];
export type RunDetails = {
  documents?: { documentId: string; outcome: "ok" | "failed"; message?: string; records?: number }[];
  notes?: string[];
  positions?: Position[];
  summary?: ReconcileSummary;
  limitations?: string[];
  coverage?: { status: string; start: string | null; end: string | null; note: string | null };
};

export const analysisRuns = sqliteTable("analysis_runs", {
  id: id(),
  projectId: projectId(),
  kind: text("kind", { enum: ["extraction", "reconciliation"] }).notNull(),
  status: text("status", { enum: ["running", "succeeded", "partial", "failed"] }).notNull(),
  provider: text("provider"),
  model: text("model"),
  authorizedBy: text("authorized_by"),
  inputsVersion: integer("inputs_version").notNull(),
  details: text("details", { mode: "json" }).$type<RunDetails>().notNull(),
  error: text("error"),
  createdAt: createdAt(),
  finishedAt: text("finished_at"),
}, (t) => [index("runs_project").on(t.projectId, t.createdAt)]);

export const findings = sqliteTable("findings", {
  id: id(),
  projectId: projectId(),
  runId: text("run_id").notNull().references(() => analysisRuns.id, { onDelete: "cascade" }),
  key: text("key").notNull(),
  type: text("type", { enum: FINDING_TYPES }).notNull(),
  obligationId: text("obligation_id").references(() => contractObligations.id, { onDelete: "cascade" }),
  deliveryId: text("delivery_id").references(() => deliveryEvidence.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  summary: text("summary").notNull(),
  expectedMinor: integer("expected_minor"),
  invoicedMinor: integer("invoiced_minor"),
  differenceMinor: integer("difference_minor"),
  eligibility: text("eligibility", { enum: ["satisfied", "not_established", "not_applicable"] }).notNull(),
  evidenceStatus: text("evidence_status", { enum: ["confirmed", "unconfirmed", "insufficient"] }).notNull(),
  logic: text("logic", { mode: "json" }).$type<string[]>().notNull(),
  missing: text("missing", { mode: "json" }).$type<string[]>().notNull(),
  alternatives: text("alternatives", { mode: "json" }).$type<string[]>().notNull(),
  recommendedAction: text("recommended_action").notNull(),
  reviewStatus: text("review_status", { enum: REVIEW_STATUSES }).notNull().default("needs_review"),
  /** What the finding rested on at the latest run that detected it. Null on findings made before this was recorded. */
  basis: text("basis", { mode: "json" }).$type<FindingBasis>(),
  /** False when the latest run no longer detects it. Kept for history, excluded from totals. */
  isCurrent: integer("is_current", { mode: "boolean" }).notNull().default(true),
  createdAt: createdAt(),
  updatedAt: text("updated_at").notNull().$defaultFn(() => new Date().toISOString()),
}, (t) => [uniqueIndex("findings_key").on(t.projectId, t.key)]);

export const findingCitations = sqliteTable("finding_citations", {
  id: id(),
  projectId: projectId(),
  findingId: text("finding_id").notNull().references(() => findings.id, { onDelete: "cascade" }),
  ordinal: integer("ordinal").notNull(),
  role: text("role").notNull(),
  label: text("label").notNull(),
  documentId: documentId(),
  sectionId: text("section_id").references(() => documentSections.id, { onDelete: "set null" }),
  location: text("location"),
  quote: text("quote"),
  quoteVerified: integer("quote_verified", { mode: "boolean" }).notNull(),
}, (t) => [index("citations_finding").on(t.findingId)]);

export const findingReviews = sqliteTable("finding_reviews", {
  id: id(),
  projectId: projectId(),
  findingId: text("finding_id").notNull().references(() => findings.id, { onDelete: "cascade" }),
  action: text("action").notNull(),
  fromStatus: text("from_status", { enum: REVIEW_STATUSES }).notNull(),
  toStatus: text("to_status", { enum: REVIEW_STATUSES }).notNull(),
  note: text("note"),
  reviewer: text("reviewer").notNull(),
  createdAt: createdAt(),
}, (t) => [index("reviews_finding").on(t.findingId)]);

/** Never contains document text. */
export const auditEvents = sqliteTable("audit_events", {
  id: id(),
  projectId: projectId(),
  actor: text("actor").notNull(),
  action: text("action").notNull(),
  subjectId: text("subject_id"),
  detail: text("detail"),
  createdAt: createdAt(),
}, (t) => [index("audit_project").on(t.projectId, t.createdAt)]);
