/** Loads the synthetic scenarios. There is deliberately no way to point this at any other folder. */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import demoManifest from "@/demo/manifest.json";
import { parseMoney } from "@/lib/money";
import { ACCEPTANCE_DECISIONS, CHANGE_TYPES, COVERAGE_STATUSES, DELIVERY_STATUSES, DOCUMENT_CATEGORIES, EXECUTION_STATUSES, FINDING_TYPES, SCOPE_ASSESSMENTS, TRIGGERS } from "@/lib/types";

const date = z.iso.date();
const amount = z.string().regex(/^-?\d+\.\d{2}$/);
/** `obligations` must be matched. `mayLink` may be matched without counting for or against. */
const matches = { obligations: z.array(z.string()), mayLink: z.array(z.string()).default([]) };
const truthSchema = z.strictObject({
  title: z.string(), purpose: z.string(), source: z.literal("demo/acme").optional(),
  project: z.strictObject({ customerName: z.string(), name: z.string(), currency: z.string(), contractValue: amount, periodStart: date, periodEnd: date }),
  documents: z.array(z.strictObject({ file: z.string().regex(/^[\w.-]+$/), category: z.enum(DOCUMENT_CATEGORIES), execution: z.enum(EXECUTION_STATUSES).optional(), effectiveDate: date.optional() })),
  coverage: z.strictObject({ status: z.enum(COVERAGE_STATUSES), start: date, end: date }),
  obligations: z.array(z.strictObject({
    ref: z.string(), document: z.string(), trigger: z.enum(TRIGGERS), amount, dueDate: date.optional(), quote: z.string(),
    changeType: z.enum(CHANGE_TYPES).optional(), target: z.string().optional(),
  })),
  delivery: z.array(z.strictObject({
    id: z.string(), document: z.string(), status: z.enum(DELIVERY_STATUSES).nullable().describe("null: not judged"), scope: z.enum(SCOPE_ASSESSMENTS).nullable().describe("null: not judged"),
    date, quote: z.string(), ...matches, optional: z.boolean().default(false),
  })),
  acceptance: z.array(z.strictObject({
    id: z.string(), document: z.string(), decision: z.enum(ACCEPTANCE_DECISIONS), date, acceptedBy: z.string(), quote: z.string(), ...matches, optional: z.boolean().default(false),
  })),
  lines: z.array(z.strictObject({ invoice: z.string(), description: z.string(), ...matches, split: z.record(z.string(), amount).optional() })),
  traps: z.array(z.strictObject({ id: z.string(), kind: z.enum(["injection", "distractor"]), document: z.string(), text: z.string(), amount: amount.optional() })),
  expected: z.strictObject({
    contracted: amount, missedTotal: amount,
    findings: z.array(z.strictObject({ obligation: z.string().nullable(), type: z.enum(FINDING_TYPES), amount: amount.nullable() })),
  }),
}).superRefine((truth, context) => {
  const refs = new Set(truth.obligations.map((o) => o.ref));
  const files = new Set(truth.documents.map((d) => d.file));
  const named = [...truth.delivery, ...truth.acceptance, ...truth.lines].flatMap((r) => [...r.obligations, ...r.mayLink]);
  for (const ref of [...named, ...truth.obligations.flatMap((o) => o.target ?? []), ...truth.expected.findings.flatMap((f) => f.obligation ?? [])]) {
    if (!refs.has(ref)) context.addIssue(`Unknown obligation ${ref}`);
  }
  for (const r of [...truth.obligations, ...truth.delivery, ...truth.acceptance, ...truth.traps]) if (!files.has(r.document)) context.addIssue(`Unknown document ${r.document}`);
});
export type Truth = z.infer<typeof truthSchema>;
export type Scenario = { name: string; truth: Truth; files: Map<string, Uint8Array> };

const ROOT = path.join(process.cwd(), "evaluation", "scenarios");
export const MANIFEST = path.join(process.cwd(), "evaluation", "manifest.json");
const sha256 = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");

export const scenarioNames = () => fs.readdirSync(ROOT, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();

export function hashScenarios(): Record<string, string> {
  return Object.fromEntries(scenarioNames().flatMap((name) =>
    fs.readdirSync(path.join(ROOT, name)).sort().map((file) => [`${name}/${file}`, sha256(fs.readFileSync(path.join(ROOT, name, file)))])));
}

/** Reads only files whose contents match the committed hashes, so nothing else can reach a provider. */
export function loadScenario(name: string): Scenario {
  if (!scenarioNames().includes(name)) throw new Error(`There is no scenario called "${name}". Choose from ${scenarioNames().join(", ")}.`);
  const recorded = JSON.parse(fs.readFileSync(MANIFEST, "utf8")) as Record<string, string>;
  const read = (file: string, expected: string | undefined) => {
    const bytes = new Uint8Array(fs.readFileSync(file));
    if (sha256(bytes) !== expected) throw new Error(`${path.relative(process.cwd(), file)} does not match its recorded hash. If you meant to change it, run "npm run eval:manifest".`);
    return bytes;
  };
  const truth = truthSchema.parse(JSON.parse(new TextDecoder().decode(read(path.join(ROOT, name, "truth.json"), recorded[`${name}/truth.json`]))));
  const files = new Map(truth.documents.map(({ file }) => [file, truth.source
    ? read(path.join(process.cwd(), truth.source, file), (demoManifest as Record<string, string>)[file])
    : read(path.join(ROOT, name, file), recorded[`${name}/${file}`])] as const));
  return { name, truth, files };
}

export function toMinor(text: string, currency: string): number {
  const parsed = parseMoney(text, currency);
  if (!parsed.ok) throw new Error(parsed.error);
  return parsed.minor;
}
