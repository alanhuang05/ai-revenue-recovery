/** Runs one scenario through the same services the app uses, then simulates a reviewer working from the truth. */
import os from "node:os";
import path from "node:path";
import { sumMinor } from "@/lib/money";
import { isMonetary } from "@/lib/review";
import type { FindingType } from "@/lib/types";
import { getConfig } from "@/server/config";
import { listObligations, listVersions, reviewObligation, saveObligation, setExecution } from "@/server/services/contracts";
import { addDocument, getSections, listDocuments } from "@/server/services/documents";
import { linkEvidence, listAcceptance, listDelivery, listLinks, matchLine, reviewEvidence, saveEvidence, setLinkStatus } from "@/server/services/evidence";
import { beginExtraction, executeExtraction, extractableDocuments, latestExtraction } from "@/server/services/extraction";
import { listFindings } from "@/server/services/findings";
import { commitImport, getCsvShape, listInvoices } from "@/server/services/invoices";
import { createProject, setCoverage } from "@/server/services/projects";
import { runReconciliation } from "@/server/services/reconciliation";
import type { LlmProvider, LlmRequest, LlmUsage } from "@/server/llm/types";
import { deliveryErrors, expectedLinks, lineKeyOf, linkKey, match, obligationErrors, score, splitFor, type Extracted, type Score } from "./score";
import { toMinor, type Scenario, type Truth } from "./scenario";

const REVIEWER = "Simulated reviewer (evaluation)";
export type Call = { task: LlmRequest["task"]; ms: number; ok: boolean };
export type Finding = { obligation: string | null; type: FindingType; amountMinor: number | null };
export type Outcome = { contractedMinor: number; missedMinor: number; findings: Finding[]; correctMinor: number; wrongMinor: number; asExpected: boolean };
export type ScenarioResult = {
  name: string; title: string; currency: string; run: number; complete: boolean; failures: string[];
  score: Score; calls: Call[]; usage: LlmUsage;
  expected: { contractedMinor: number; missedMinor: number; findings: Finding[] };
  /** The reviewer confirms what is right and rejects what is wrong, but never corrects or adds anything. */
  decisionsOnly: Outcome;
  /** The reviewer also corrects mistakes and adds what the extraction missed. */
  fullReview: Outcome & { corrections: number; additions: number };
};

/** Evaluation records must never reach the working database. */
function requireScratch() {
  const inside = path.relative(os.tmpdir(), getConfig().dataDir);
  if (!inside || inside.startsWith("..") || path.isAbsolute(inside)) throw new Error("The evaluation only runs in a temporary data folder.");
}

function measured(provider: LlmProvider, calls: Call[]): LlmProvider {
  return {
    name: provider.name, model: provider.model, external: provider.external,
    async generate(request) {
      const start = performance.now();
      let ok = false;
      try { const answer = await provider.generate(request); ok = true; return answer; }
      finally { calls.push({ task: request.task, ms: Math.round(performance.now() - start), ok }); }
    },
  };
}

function readExtracted(projectId: string): Extracted {
  const documents = listDocuments(projectId);
  const file = new Map(documents.map((d) => [d.id, d.filename]));
  const base = (r: { id: string; documentId: string | null; quote: string | null; quoteVerified: boolean }) => ({ id: r.id, document: file.get(r.documentId ?? "") ?? "", quote: r.quote, quoteVerified: r.quoteVerified });
  return {
    texts: new Map(documents.map((d) => [d.filename, getSections(projectId, d.id).map((s) => s.text).join("\n")])),
    obligations: listObligations(projectId).map((o) => ({ ...base(o), ref: o.ref, trigger: o.trigger, amountMinor: o.amountMinor, currency: o.currency, dueDate: o.dueDate, changeType: o.amendment?.changeType ?? null, targetId: o.amendment?.targetObligationId ?? null })),
    delivery: listDelivery(projectId).map((d) => ({ ...base(d), title: d.title, status: d.status, scope: d.scope })),
    acceptance: listAcceptance(projectId).map((a) => ({ ...base(a), title: a.title, decision: a.decision })),
    lines: listInvoices(projectId).flatMap((i) => i.lines.map((l) => ({ id: l.id, invoice: i.number, description: l.description, amountMinor: l.amountMinor }))),
    links: listLinks(projectId).filter((l) => l.status !== "rejected").map((l) => ({
      id: l.id, obligationId: l.obligationId, kind: l.deliveryId ? "delivery" as const : l.acceptanceId ? "acceptance" as const : "line" as const,
      targetId: (l.deliveryId ?? l.acceptanceId ?? l.invoiceLineId)!, allocatedMinor: l.allocatedMinor,
    })),
  };
}

export async function runScenario(scenario: Scenario, provider: LlmProvider, usage: LlmUsage = { inputTokens: 0, outputTokens: 0 }, run = 1): Promise<ScenarioResult> {
  requireScratch();
  const { truth } = scenario;
  const projectId = createProject(truth.project).id;
  const documentId = new Map<string, string>();
  for (const { file, category } of truth.documents) {
    const document = await addDocument(projectId, { filename: file, bytes: scenario.files.get(file)!, category }, { isFixture: true });
    documentId.set(file, document.id);
    if (category === "invoice_export") commitImport(projectId, document.id, getCsvShape(projectId, document.id).mapping);
  }

  const calls: Call[] = [];
  const meter = measured(provider, calls);
  const ids = extractableDocuments(projectId).map((d) => d.id);
  // Starting the live command is the authorisation, and only hash-checked synthetic files can be loaded.
  const extraction = beginExtraction(projectId, meter, ids, { authorized: true, actor: REVIEWER });
  await executeExtraction(projectId, extraction.id, meter, ids);
  const { details } = latestExtraction(projectId)!;
  const name = new Map([...documentId].map(([file, id]) => [id, file]));
  const failures = [
    ...(details.documents ?? []).filter((d) => d.outcome === "failed").map((d) => `${name.get(d.documentId)}: ${d.message}`),
    ...(details.notes ?? []).filter((n) => n.startsWith("Matches could not")),
  ];
  const result = score(truth, readExtracted(projectId));

  /* Human review, in two passes over the same project. */
  for (const version of listVersions(projectId)) {
    const source = truth.documents.find((d) => d.file === name.get(version.documentId ?? ""))!;
    if (source.execution && source.execution !== "unknown") setExecution(projectId, version.id, { status: source.execution, effectiveDate: source.effectiveDate ?? "", note: "The signature lines were checked in the synthetic document." }, REVIEWER);
  }
  setCoverage(projectId, { ...truth.coverage, note: "" }, REVIEWER);
  decide(projectId, truth);
  const decisionsOnly = outcome(projectId, truth);
  const effort = complete(projectId, truth, documentId);
  const fullReview = { ...outcome(projectId, truth), ...effort };
  return {
    name: scenario.name, title: truth.title, currency: truth.project.currency, run, complete: failures.length === 0, failures,
    score: result, calls, usage, expected: expectedOutcome(truth), decisionsOnly, fullReview,
  };
}

function decide(projectId: string, truth: Truth) {
  const x = readExtracted(projectId);
  const m = match(truth, x);
  for (const o of x.obligations) {
    const want = truth.obligations.find((t) => m.obligations.byTruth.get(t.ref)?.id === o.id);
    reviewObligation(projectId, o.id, want && !obligationErrors(truth, m, want, o).length ? "confirmed" : "rejected", REVIEWER);
  }
  for (const d of x.delivery) {
    const want = truth.delivery.find((t) => m.delivery.byTruth.get(t.id)?.id === d.id);
    reviewEvidence(projectId, "delivery", d.id, want && !deliveryErrors(want, d).length ? "confirmed" : "rejected", REVIEWER);
  }
  for (const a of x.acceptance) {
    const want = truth.acceptance.find((t) => m.acceptance.byTruth.get(t.id)?.id === a.id);
    reviewEvidence(projectId, "acceptance", a.id, want?.decision === a.decision ? "confirmed" : "rejected", REVIEWER);
  }
  const { required, tolerated } = expectedLinks(truth);
  for (const link of x.links) {
    const key = linkKey(m, link);
    const right = key !== null && (required.has(key) || tolerated.has(key));
    // A right match with a wrong split can be neither confirmed nor rejected, so it stays open.
    if (right && splitFor(truth, key) !== link.allocatedMinor) continue;
    setLinkStatus(projectId, link.id, right ? "confirmed" : "rejected", REVIEWER);
  }
  const unrelated = new Set(truth.lines.filter((l) => !l.obligations.length).map(lineKeyOf));
  for (const [id, key] of m.lineKey) if (unrelated.has(key)) matchLine(projectId, id, [], true);
}

/** Corrects wrong records and adds missing ones from the truth, counting each. */
function complete(projectId: string, truth: Truth, documentId: Map<string, string>) {
  const effort = { corrections: 0, additions: 0 };
  const count = (existing: unknown) => { effort[existing ? "corrections" : "additions"] += 1; };
  const start = match(truth, readExtracted(projectId));
  const confirmed = new Set([...listObligations(projectId), ...listDelivery(projectId), ...listAcceptance(projectId)].filter((r) => r.reviewStatus === "confirmed").map((r) => r.id));
  const ids = new Map([...start.obligations.byTruth].map(([ref, o]) => [ref, o.id]));
  for (const want of truth.obligations) {
    const existing = ids.get(want.ref);
    if (existing && confirmed.has(existing)) continue;
    const version = listVersions(projectId).find((v) => v.documentId === documentId.get(want.document))!;
    const inUse = listObligations(projectId).filter((o) => o.versionId === version.id && o.id !== existing).map((o) => o.ref);
    count(existing);
    ids.set(want.ref, saveObligation(projectId, version.id, {
      ref: inUse.includes(want.ref) ? `${want.ref} (added)` : want.ref, description: want.ref, trigger: want.trigger, condition: "", amount: want.amount, currency: truth.project.currency,
      dueDate: want.dueDate ?? "", clause: "", quote: want.quote, changeType: want.changeType, targetObligationId: want.target && ids.get(want.target),
    }, existing));
  }
  const evidence = new Map<string, string>();
  for (const kind of ["delivery", "acceptance"] as const) for (const want of truth[kind]) {
    const existing = start[kind].byTruth.get(want.id)?.id;
    if (!existing && want.optional) continue;
    evidence.set(`${kind} > ${want.id}`, existing ?? "");
    if (existing && confirmed.has(existing)) continue;
    count(existing);
    const common = { title: want.id, date: want.date, documentId: documentId.get(want.document)!, quote: want.quote };
    evidence.set(`${kind} > ${want.id}`, saveEvidence(projectId, "decision" in want
      ? { kind: "acceptance", ...common, decision: want.decision, acceptedBy: want.acceptedBy }
      : { kind: "delivery", ...common, status: want.status ?? "unknown", scope: want.scope ?? "unknown" }, existing));
  }
  const live = new Set(listLinks(projectId).filter((l) => l.status === "confirmed").map((l) => `${l.obligationId} ${l.deliveryId ?? l.acceptanceId ?? l.invoiceLineId}`));
  for (const key of expectedLinks(truth).required) {
    const [ref, kind, target] = key.split(" > ") as [string, "delivery" | "acceptance" | "line", string];
    if (kind === "line") continue;
    const id = evidence.get(`${kind} > ${target}`)!;
    if (live.has(`${ids.get(ref)} ${id}`)) continue;
    count(false);
    linkEvidence(projectId, ids.get(ref)!, kind, id);
  }
  for (const line of truth.lines) {
    const id = start.lineId.get(lineKeyOf(line))!;
    if (!line.obligations.length || line.obligations.every((ref) => live.has(`${ids.get(ref)} ${id}`))) continue;
    count(false);
    matchLine(projectId, id, line.obligations.map((ref) => ({ obligationId: ids.get(ref)!, amount: line.split?.[ref] ?? "" })));
  }
  return effort;
}

const sortKey = (f: Finding) => JSON.stringify([f.obligation, f.type, f.amountMinor]);
const sorted = (findings: Finding[]) => findings.toSorted((a, b) => sortKey(a).localeCompare(sortKey(b)));

function expectedOutcome(truth: Truth) {
  const minor = (text: string) => toMinor(text, truth.project.currency);
  return {
    contractedMinor: minor(truth.expected.contracted), missedMinor: minor(truth.expected.missedTotal),
    findings: sorted(truth.expected.findings.map((f) => ({ obligation: f.obligation, type: f.type, amountMinor: f.amount === null ? null : minor(f.amount) }))),
  };
}

function outcome(projectId: string, truth: Truth): Outcome {
  const expected = expectedOutcome(truth);
  // With every obligation missed or rejected there is nothing to reconcile, and so nothing is claimed.
  if (!listObligations(projectId).some((o) => o.reviewStatus !== "rejected")) return { contractedMinor: 0, missedMinor: 0, findings: [], correctMinor: 0, wrongMinor: 0, asExpected: false };
  const { details } = runReconciliation(projectId);
  const { truthOf } = match(truth, readExtracted(projectId)).obligations;
  const findings = sorted(listFindings(projectId).filter((f) => f.isCurrent).map((f) => ({ obligation: f.obligationId ? truthOf.get(f.obligationId) ?? "not in the truth" : null, type: f.type, amountMinor: f.differenceMinor })));
  const perObligation = (list: Finding[]) => new Map(list.filter((f) => isMonetary(f.type)).map((f) => [f.obligation, f.amountMinor ?? 0]));
  const [wanted, got] = [perObligation(expected.findings), perObligation(findings)];
  const { contractedMinor, discrepancyMinor: missedMinor } = details.summary!;
  return {
    contractedMinor, missedMinor, findings,
    correctMinor: sumMinor([...got].map(([key, minor]) => Math.min(minor, wanted.get(key) ?? 0))),
    wrongMinor: sumMinor([...got].map(([key, minor]) => Math.max(0, minor - (wanted.get(key) ?? 0)))),
    asExpected: contractedMinor === expected.contractedMinor && missedMinor === expected.missedMinor && JSON.stringify(findings) === JSON.stringify(expected.findings),
  };
}
