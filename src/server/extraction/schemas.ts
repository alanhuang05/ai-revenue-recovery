import { z } from "zod";
import { ACCEPTANCE_DECISIONS, CHANGE_TYPES, DELIVERY_STATUSES, SCOPE_ASSESSMENTS, TRIGGERS } from "@/lib/types";

const nullable = z.string().nullable();

export const contractSchema = z.strictObject({
  title: z.string().describe("Short name of the agreement or amendment"),
  effective_date: nullable.describe("YYYY-MM-DD if explicitly stated, otherwise null"),
  execution_observation: nullable.describe("What the document shows about signatures, such as blank or completed blocks. Null if nothing is shown"),
  obligations: z.array(z.strictObject({
    ref: z.string().min(1).describe("Short label used in the document, such as M3 or CO-2"),
    description: z.string().min(1),
    trigger: z.enum(TRIGGERS).describe("The event that makes the amount billable. unknown if not stated"),
    condition: z.string().describe("The billing condition in plain words"),
    amount: nullable.describe("Decimal string without symbols, such as 15000.00. Null if not stated"),
    currency: nullable.describe("ISO 4217 code. Null if not stated"),
    due_date: nullable.describe("YYYY-MM-DD if explicitly stated, otherwise null"),
    clause: nullable.describe("Clause or section number"),
    quote: z.string().describe("Exact text copied from the document that states the amount and condition"),
    change_type: z.enum(CHANGE_TYPES).nullable().describe("Amendments only, otherwise null"),
    target_ref: nullable.describe("Label of the earlier obligation being replaced or modified"),
    note: nullable.describe("Anything uncertain that a reviewer should check"),
  })),
});
export type ContractExtraction = z.infer<typeof contractSchema>;

export const evidenceSchema = z.strictObject({
  delivery: z.array(z.strictObject({
    title: z.string().min(1),
    date: nullable.describe("YYYY-MM-DD if explicitly stated, otherwise null"),
    status: z.enum(DELIVERY_STATUSES),
    scope: z.enum(SCOPE_ASSESSMENTS),
    clause: nullable,
    quote: z.string(),
  })),
  acceptance: z.array(z.strictObject({
    title: z.string().min(1),
    date: nullable.describe("YYYY-MM-DD if explicitly stated, otherwise null"),
    decision: z.enum(ACCEPTANCE_DECISIONS),
    accepted_by: nullable,
    clause: nullable,
    quote: z.string(),
  })),
});
export type EvidenceExtraction = z.infer<typeof evidenceSchema>;

export const linksSchema = z.strictObject({
  links: z.array(z.strictObject({
    obligation: z.string().describe("Alias starting with O"),
    target: z.string().describe("Alias starting with D, A or L"),
    allocated_amount: nullable.describe("Only when one invoice line covers several obligations: the part for this one"),
    rationale: z.string(),
  })),
});
export type LinksExtraction = z.infer<typeof linksSchema>;
