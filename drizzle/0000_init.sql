CREATE TABLE `acceptance_evidence` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`title` text NOT NULL,
	`date` text,
	`decision` text NOT NULL,
	`accepted_by` text,
	`document_id` text,
	`section_id` text,
	`clause` text,
	`quote` text,
	`quote_verified` integer DEFAULT false NOT NULL,
	`review_status` text DEFAULT 'needs_review' NOT NULL,
	`source` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`document_id`) REFERENCES `documents`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`section_id`) REFERENCES `document_sections`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `acceptance_project` ON `acceptance_evidence` (`project_id`);--> statement-breakpoint
CREATE TABLE `analysis_runs` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`kind` text NOT NULL,
	`status` text NOT NULL,
	`provider` text,
	`model` text,
	`authorized_by` text,
	`inputs_version` integer NOT NULL,
	`details` text NOT NULL,
	`error` text,
	`created_at` text NOT NULL,
	`finished_at` text,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `runs_project` ON `analysis_runs` (`project_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `audit_events` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`actor` text NOT NULL,
	`action` text NOT NULL,
	`subject_id` text,
	`detail` text,
	`created_at` text NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `audit_project` ON `audit_events` (`project_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `contract_amendments` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`obligation_id` text NOT NULL,
	`change_type` text NOT NULL,
	`target_obligation_id` text,
	`created_at` text NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`obligation_id`) REFERENCES `contract_obligations`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`target_obligation_id`) REFERENCES `contract_obligations`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `amendments_obligation` ON `contract_amendments` (`obligation_id`);--> statement-breakpoint
CREATE TABLE `contract_obligations` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`version_id` text NOT NULL,
	`ref` text NOT NULL,
	`description` text NOT NULL,
	`trigger` text NOT NULL,
	`condition` text DEFAULT '' NOT NULL,
	`amount_minor` integer,
	`currency` text,
	`due_date` text,
	`document_id` text,
	`section_id` text,
	`clause` text,
	`quote` text,
	`quote_verified` integer DEFAULT false NOT NULL,
	`review_status` text DEFAULT 'needs_review' NOT NULL,
	`review_notes` text,
	`edited` integer DEFAULT false NOT NULL,
	`source` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`version_id`) REFERENCES `contract_versions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`document_id`) REFERENCES `documents`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`section_id`) REFERENCES `document_sections`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `obligations_ref` ON `contract_obligations` (`version_id`,`ref`);--> statement-breakpoint
CREATE INDEX `obligations_project` ON `contract_obligations` (`project_id`);--> statement-breakpoint
CREATE TABLE `contract_versions` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`document_id` text,
	`kind` text NOT NULL,
	`label` text NOT NULL,
	`effective_date` text,
	`execution_status` text DEFAULT 'unknown' NOT NULL,
	`execution_observation` text,
	`execution_note` text,
	`execution_set_by` text,
	`execution_set_at` text,
	`created_at` text NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`document_id`) REFERENCES `documents`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `versions_document` ON `contract_versions` (`document_id`);--> statement-breakpoint
CREATE INDEX `versions_project` ON `contract_versions` (`project_id`);--> statement-breakpoint
CREATE TABLE `delivery_evidence` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`title` text NOT NULL,
	`date` text,
	`status` text NOT NULL,
	`scope` text NOT NULL,
	`document_id` text,
	`section_id` text,
	`clause` text,
	`quote` text,
	`quote_verified` integer DEFAULT false NOT NULL,
	`review_status` text DEFAULT 'needs_review' NOT NULL,
	`source` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`document_id`) REFERENCES `documents`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`section_id`) REFERENCES `document_sections`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `delivery_project` ON `delivery_evidence` (`project_id`);--> statement-breakpoint
CREATE TABLE `document_sections` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`document_id` text NOT NULL,
	`ordinal` integer NOT NULL,
	`label` text NOT NULL,
	`text` text NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`document_id`) REFERENCES `documents`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `sections_order` ON `document_sections` (`document_id`,`ordinal`);--> statement-breakpoint
CREATE TABLE `documents` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`filename` text NOT NULL,
	`category` text NOT NULL,
	`extension` text NOT NULL,
	`size_bytes` integer NOT NULL,
	`sha256` text NOT NULL,
	`storage_key` text NOT NULL,
	`parse_status` text DEFAULT 'pending' NOT NULL,
	`parse_message` text,
	`is_fixture` integer DEFAULT false NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `documents_project_hash` ON `documents` (`project_id`,`sha256`);--> statement-breakpoint
CREATE TABLE `evidence_links` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`obligation_id` text NOT NULL,
	`delivery_id` text,
	`acceptance_id` text,
	`invoice_line_id` text,
	`allocated_minor` integer,
	`status` text DEFAULT 'suggested' NOT NULL,
	`rationale` text,
	`source` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`obligation_id`) REFERENCES `contract_obligations`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`delivery_id`) REFERENCES `delivery_evidence`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`acceptance_id`) REFERENCES `acceptance_evidence`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`invoice_line_id`) REFERENCES `invoice_line_items`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "one_target" CHECK(("evidence_links"."delivery_id" is not null) + ("evidence_links"."acceptance_id" is not null) + ("evidence_links"."invoice_line_id" is not null) = 1)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `links_delivery` ON `evidence_links` (`obligation_id`,`delivery_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `links_acceptance` ON `evidence_links` (`obligation_id`,`acceptance_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `links_line` ON `evidence_links` (`obligation_id`,`invoice_line_id`);--> statement-breakpoint
CREATE INDEX `links_project` ON `evidence_links` (`project_id`);--> statement-breakpoint
CREATE TABLE `finding_citations` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`finding_id` text NOT NULL,
	`ordinal` integer NOT NULL,
	`role` text NOT NULL,
	`label` text NOT NULL,
	`document_id` text,
	`section_id` text,
	`location` text,
	`quote` text,
	`quote_verified` integer NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`finding_id`) REFERENCES `findings`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`document_id`) REFERENCES `documents`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`section_id`) REFERENCES `document_sections`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `citations_finding` ON `finding_citations` (`finding_id`);--> statement-breakpoint
CREATE TABLE `finding_reviews` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`finding_id` text NOT NULL,
	`action` text NOT NULL,
	`from_status` text NOT NULL,
	`to_status` text NOT NULL,
	`note` text,
	`reviewer` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`finding_id`) REFERENCES `findings`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `reviews_finding` ON `finding_reviews` (`finding_id`);--> statement-breakpoint
CREATE TABLE `findings` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`run_id` text NOT NULL,
	`key` text NOT NULL,
	`type` text NOT NULL,
	`obligation_id` text,
	`delivery_id` text,
	`title` text NOT NULL,
	`summary` text NOT NULL,
	`expected_minor` integer,
	`invoiced_minor` integer,
	`difference_minor` integer,
	`eligibility` text NOT NULL,
	`evidence_status` text NOT NULL,
	`logic` text NOT NULL,
	`missing` text NOT NULL,
	`alternatives` text NOT NULL,
	`recommended_action` text NOT NULL,
	`review_status` text DEFAULT 'needs_review' NOT NULL,
	`is_current` integer DEFAULT true NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`run_id`) REFERENCES `analysis_runs`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`obligation_id`) REFERENCES `contract_obligations`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`delivery_id`) REFERENCES `delivery_evidence`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `findings_key` ON `findings` (`project_id`,`key`);--> statement-breakpoint
CREATE TABLE `invoice_imports` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`document_id` text NOT NULL,
	`mapping` text NOT NULL,
	`status` text NOT NULL,
	`total_rows` integer NOT NULL,
	`imported_rows` integer NOT NULL,
	`duplicate_rows` integer NOT NULL,
	`error_rows` integer NOT NULL,
	`issues` text NOT NULL,
	`acknowledged_note` text,
	`created_at` text NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`document_id`) REFERENCES `documents`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `imports_document` ON `invoice_imports` (`document_id`);--> statement-breakpoint
CREATE TABLE `invoice_line_items` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`invoice_id` text NOT NULL,
	`document_id` text NOT NULL,
	`row_number` integer NOT NULL,
	`raw_row` text NOT NULL,
	`description` text NOT NULL,
	`amount_minor` integer NOT NULL,
	`excluded` integer DEFAULT false NOT NULL,
	`unrelated` integer DEFAULT false NOT NULL,
	`edited` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`invoice_id`) REFERENCES `invoices`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`document_id`) REFERENCES `documents`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `lines_project` ON `invoice_line_items` (`project_id`);--> statement-breakpoint
CREATE INDEX `lines_invoice` ON `invoice_line_items` (`invoice_id`);--> statement-breakpoint
CREATE TABLE `invoices` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`import_id` text NOT NULL,
	`number` text NOT NULL,
	`number_key` text NOT NULL,
	`invoice_date` text NOT NULL,
	`currency` text NOT NULL,
	`status` text NOT NULL,
	`is_credit` integer DEFAULT false NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`import_id`) REFERENCES `invoice_imports`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `invoices_number` ON `invoices` (`project_id`,`number_key`);--> statement-breakpoint
CREATE TABLE `projects` (
	`id` text PRIMARY KEY NOT NULL,
	`customer_name` text NOT NULL,
	`name` text NOT NULL,
	`currency` text NOT NULL,
	`contract_value_minor` integer NOT NULL,
	`period_start` text NOT NULL,
	`period_end` text NOT NULL,
	`is_demo` integer DEFAULT false NOT NULL,
	`coverage_status` text DEFAULT 'unknown' NOT NULL,
	`coverage_start` text,
	`coverage_end` text,
	`coverage_note` text,
	`inputs_version` integer DEFAULT 0 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
