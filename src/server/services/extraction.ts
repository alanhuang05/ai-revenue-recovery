import "server-only";
import { and, desc, eq, inArray } from "drizzle-orm";
import type { z } from "zod";
import { isIsoDate } from "@/lib/dates";
import { formatMoney, isSupportedCurrency, parseMoney } from "@/lib/money";
import { locateQuote, normalizeText, quoteContainsAmount } from "@/lib/quotes";
import { getConfig } from "@/server/config";
import { getDb } from "@/server/db/client";
import {
  acceptanceEvidence, analysisRuns, contractAmendments, contractObligations, contractVersions, deliveryEvidence, evidenceLinks, type RunDetails,
} from "@/server/db/schema";
import { UserError } from "@/server/errors";
import { chunkSections, CONTRACT_SYSTEM, documentPrompt, EVIDENCE_SYSTEM, LINKS_SYSTEM, linksPrompt } from "@/server/extraction/prompts";
import { contractSchema, evidenceSchema, linksSchema, type ContractExtraction, type EvidenceExtraction } from "@/server/extraction/schemas";
import { LlmError, type LinkItem, type LlmProvider, type LlmRequest } from "@/server/llm/types";
import { listObligations, listVersions } from "./contracts";
import { getSections, listDocuments, type DocumentRow } from "./documents";
import { listAcceptance, listDelivery } from "./evidence";
import { listInvoices } from "./invoices";
import { audit, inputsChanged, requireProject } from "./shared";

const STALE_RUN_MS = 60 * 60 * 1000;

/** Calls the provider and validates the result, retrying once if the response is malformed. */
export async function generateValidated<S extends z.ZodType>(provider: LlmProvider, request: LlmRequest & { schema: S }): Promise<z.infer<S>> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      const parsed = request.schema.safeParse(await provider.generate(request));
      if (parsed.success) return parsed.data;
      throw new LlmError("The model response did not match the expected structure.", true);
    } catch (error) {
      if (error instanceof LlmError && error.retryable && attempt < 2) continue;
      throw error;
    }
  }
}

const refKey = (ref: string) => ref.toLowerCase().replace(/milestone/g, "m").replace(/change\s*order/g, "co").replace(/[^a-z0-9]/g, "");
const dateOrNull = (value: string | null) => (value && isIsoDate(value) ? value : null);

export function extractableDocuments(projectId: string): DocumentRow[] {
  return listDocuments(projectId).filter((d) => d.parseStatus === "parsed" && d.category !== "invoice_export");
}

export function latestExtraction(projectId: string) {
  return getDb().select().from(analysisRuns).where(and(eq(analysisRuns.projectId, projectId), eq(analysisRuns.kind, "extraction")))
    .orderBy(desc(analysisRuns.createdAt)).limit(1).get();
}

/** Creates the run record. External providers require the operator's explicit authorisation for these documents. */
export function beginExtraction(projectId: string, provider: LlmProvider, documentIds: string[], options: { authorized: boolean; actor?: string }) {
  const project = requireProject(projectId);
  if (provider.external && !options.authorized) throw new UserError("Confirm that you are authorised to send these documents to the model provider.");
  const available = extractableDocuments(projectId);
  const chosen = available.filter((d) => documentIds.includes(d.id));
  if (!chosen.length || chosen.length !== new Set(documentIds).size) throw new UserError("Choose at least one readable document from this project.");
  const last = latestExtraction(projectId);
  if (last?.status === "running" && Date.now() - Date.parse(last.createdAt) < STALE_RUN_MS) throw new UserError("An extraction is already running for this project.");
  const actor = options.actor ?? getConfig().operator;
  return getDb().transaction((tx) => {
    if (last?.status === "running") tx.update(analysisRuns).set({ status: "failed", error: "Interrupted before it finished." }).where(eq(analysisRuns.id, last.id)).run();
    const run = tx.insert(analysisRuns).values({
      projectId, kind: "extraction", status: "running", provider: provider.name, model: provider.model,
      authorizedBy: provider.external ? actor : null, inputsVersion: project.inputsVersion, details: { documents: [], notes: [] },
    }).returning().get();
    audit(tx, projectId, provider.external ? "External document processing authorised" : "Fixture extraction started", {
      subjectId: run.id, actor, detail: `${chosen.length} documents, ${provider.name} ${provider.model}`,
    });
    return run;
  });
}

/** Contracts first, then evidence in the light of those obligations, then proposed links. One failed document does not stop the rest. */
export async function executeExtraction(projectId: string, runId: string, provider: LlmProvider, documentIds: string[]): Promise<void> {
  const details: RunDetails & { documents: NonNullable<RunDetails["documents"]>; notes: string[] } = { documents: [], notes: [] };
  const finish = (status: "succeeded" | "partial" | "failed", error?: string) =>
    getDb().update(analysisRuns).set({ status, details, error, finishedAt: new Date().toISOString() }).where(and(eq(analysisRuns.projectId, projectId), eq(analysisRuns.id, runId))).run();
  try {
    const order = { contract: 0, amendment: 1, delivery: 2, acceptance: 3, other: 4, invoice_export: 5 };
    const chosen = extractableDocuments(projectId).filter((d) => documentIds.includes(d.id)).sort((a, b) => order[a.category] - order[b.category]);
    for (const document of chosen) {
      try {
        const isContract = document.category === "contract" || document.category === "amendment";
        const records = isContract ? await extractContract(projectId, document, provider) : await extractEvidence(projectId, document, provider);
        details.documents.push({ documentId: document.id, outcome: "ok", records });
      } catch (error) {
        details.documents.push({ documentId: document.id, outcome: "failed", message: safeMessage(error) });
      }
    }
    try {
      const links = await extractLinks(projectId, provider);
      details.notes.push(`${links} new ${links === 1 ? "match" : "matches"} suggested.`);
    } catch (error) {
      details.notes.push(`Matches could not be suggested. ${safeMessage(error)}`);
    }
    const failed = details.documents.filter((d) => d.outcome === "failed").length;
    finish(failed === 0 ? "succeeded" : failed === details.documents.length ? "failed" : "partial", failed ? `${failed} of ${details.documents.length} documents could not be processed.` : undefined);
  } catch (error) {
    finish("failed", safeMessage(error));
  }
}

function safeMessage(error: unknown): string {
  return error instanceof LlmError || error instanceof UserError ? error.message : "An unexpected error occurred while saving the results.";
}

async function extractContract(projectId: string, document: DocumentRow, provider: LlmProvider): Promise<number> {
  const sections = getSections(projectId, document.id);
  const version = listVersions(projectId).find((v) => v.documentId === document.id);
  if (!version) throw new UserError("This document has no contract version.");
  const others = () => listObligations(projectId).filter((o) => o.versionId !== version.id && o.reviewStatus !== "rejected");
  const known = version.kind === "amendment" ? others().map((o) => `${o.ref}: ${o.description}`) : [];
  const results: ContractExtraction[] = [];
  for (const chunk of chunkSections(sections)) {
    results.push(await generateValidated(provider, {
      task: "contract", system: CONTRACT_SYSTEM, schema: contractSchema, documentSha256: document.sha256,
      prompt: `This is ${version.kind === "amendment" ? "an amendment or change order" : "an original agreement or statement of work"}.\n\n${documentPrompt(chunk, known)}`,
    }));
  }
  const source = provider.external ? "llm" as const : "fixture" as const;
  return getDb().transaction((tx) => {
    const first = results[0]!;
    tx.update(contractVersions).set({
      label: first.title.slice(0, 160),
      executionObservation: results.map((r) => r.execution_observation).filter(Boolean).join(" ") || null,
      ...(version.executionStatus === "unknown" ? { effectiveDate: dateOrNull(results.map((r) => r.effective_date).find(Boolean) ?? null) } : {}),
    }).where(eq(contractVersions.id, version.id)).run();
    // Replace earlier unreviewed output. Anything a person touched is kept.
    tx.delete(contractObligations).where(and(
      eq(contractObligations.versionId, version.id), eq(contractObligations.reviewStatus, "needs_review"),
      eq(contractObligations.edited, false), inArray(contractObligations.source, ["llm", "fixture"]),
    )).run();
    const taken = new Set(tx.select({ ref: contractObligations.ref }).from(contractObligations).where(eq(contractObligations.versionId, version.id)).all().map((r) => refKey(r.ref)));
    let inserted = 0;
    for (const item of results.flatMap((r) => r.obligations)) {
      const key = refKey(item.ref);
      if (taken.has(key)) continue;
      taken.add(key);
      const notes: string[] = item.note ? [item.note] : [];
      const currency = item.currency?.toUpperCase() ?? null;
      let amountMinor: number | null = null;
      if (item.amount !== null && currency && isSupportedCurrency(currency)) {
        const amount = parseMoney(item.amount, currency);
        if (amount.ok) amountMinor = amount.minor;
        else notes.push("The extracted amount could not be read.");
      } else if (item.amount !== null) notes.push("An amount was found, but its currency is missing or unsupported.");
      const located = locateQuote(item.quote, sections);
      if (!located) notes.push("The quotation was not found in the source document. Check these terms against the original.");
      else if (amountMinor !== null && !quoteContainsAmount(item.quote, amountMinor, currency!)) notes.push(`The quotation does not state ${formatMoney(amountMinor, currency!)}.`);
      if (item.due_date && !dateOrNull(item.due_date)) notes.push("The extracted due date could not be read.");
      const row = tx.insert(contractObligations).values({
        projectId, versionId: version.id, documentId: document.id, ref: item.ref.trim().slice(0, 40), description: item.description.slice(0, 400),
        trigger: item.trigger, condition: item.condition.slice(0, 1000), amountMinor, currency, dueDate: dateOrNull(item.due_date),
        clause: item.clause, quote: item.quote, quoteVerified: !!located, sectionId: located?.sectionId ?? null,
        reviewNotes: notes.join(" ") || null, source,
      }).returning().get();
      if (version.kind === "amendment") {
        const wanted = item.target_ref ? refKey(item.target_ref) : null;
        const targets = wanted ? others().filter((o) => refKey(o.ref) === wanted) : [];
        tx.insert(contractAmendments).values({
          projectId, obligationId: row.id, changeType: item.change_type ?? "unclear", targetObligationId: targets.length === 1 ? targets[0]!.id : null,
        }).run();
      }
      inserted += 1;
    }
    inputsChanged(tx, projectId);
    return inserted;
  });
}

async function extractEvidence(projectId: string, document: DocumentRow, provider: LlmProvider): Promise<number> {
  const sections = getSections(projectId, document.id);
  const known = listObligations(projectId).filter((o) => o.reviewStatus !== "rejected").map((o) => `${o.ref}: ${o.description}`);
  const results: EvidenceExtraction[] = [];
  for (const chunk of chunkSections(sections)) {
    results.push(await generateValidated(provider, {
      task: "evidence", system: EVIDENCE_SYSTEM, schema: evidenceSchema, documentSha256: document.sha256, prompt: documentPrompt(chunk, known),
    }));
  }
  const source = provider.external ? "llm" as const : "fixture" as const;
  return getDb().transaction((tx) => {
    let inserted = 0;
    const cite = (item: { quote: string; clause: string | null }) => {
      const located = locateQuote(item.quote, sections);
      return { documentId: document.id, quote: item.quote, clause: item.clause, quoteVerified: !!located, sectionId: located?.sectionId ?? null };
    };
    for (const table of [deliveryEvidence, acceptanceEvidence]) {
      tx.delete(table).where(and(eq(table.documentId, document.id), eq(table.reviewStatus, "needs_review"), inArray(table.source, ["llm", "fixture"]))).run();
    }
    const kept = new Set([deliveryEvidence, acceptanceEvidence].flatMap((table) =>
      tx.select({ quote: table.quote }).from(table).where(eq(table.documentId, document.id)).all().map((r) => normalizeText(r.quote ?? ""))));
    for (const item of results.flatMap((r) => r.delivery)) {
      if (kept.has(normalizeText(item.quote))) continue;
      tx.insert(deliveryEvidence).values({ projectId, title: item.title.slice(0, 300), date: dateOrNull(item.date), status: item.status, scope: item.scope, source, ...cite(item) }).run();
      inserted += 1;
    }
    for (const item of results.flatMap((r) => r.acceptance)) {
      if (kept.has(normalizeText(item.quote))) continue;
      tx.insert(acceptanceEvidence).values({ projectId, title: item.title.slice(0, 300), date: dateOrNull(item.date), decision: item.decision, acceptedBy: item.accepted_by, source, ...cite(item) }).run();
      inserted += 1;
    }
    inputsChanged(tx, projectId);
    return inserted;
  });
}

async function extractLinks(projectId: string, provider: LlmProvider): Promise<number> {
  const project = requireProject(projectId);
  const items: (LinkItem & { id: string })[] = [];
  const add = (prefix: string, kind: LinkItem["kind"], id: string, text: string, ref?: string) =>
    items.push({ alias: `${prefix}${items.filter((i) => i.kind === kind).length + 1}`, kind, id, text, ref });
  for (const o of listObligations(projectId)) {
    if (o.reviewStatus !== "rejected") add("O", "obligation", o.id, `${o.ref}. ${o.description}. Condition: ${o.condition}. Amount: ${o.amountMinor === null ? "unknown" : formatMoney(o.amountMinor, o.currency!)}`, o.ref);
  }
  for (const d of listDelivery(projectId)) if (d.reviewStatus !== "rejected") add("D", "delivery", d.id, `${d.title}. ${d.status}. ${d.date ?? "undated"}. "${d.quote ?? ""}"`, d.title);
  for (const a of listAcceptance(projectId)) if (a.reviewStatus !== "rejected") add("A", "acceptance", a.id, `${a.title}. ${a.decision}. ${a.date ?? "undated"}. "${a.quote ?? ""}"`, a.title);
  const lineAmounts = new Map<string, number>();
  for (const invoice of listInvoices(projectId)) for (const line of invoice.lines) {
    lineAmounts.set(line.id, line.amountMinor);
    add("L", "invoice_line", line.id, `${invoice.number}, ${invoice.invoiceDate}. ${line.description}. ${formatMoney(line.amountMinor, project.currency)}`, invoice.number);
  }
  if (!items.some((i) => i.kind === "obligation") || !items.some((i) => i.kind !== "obligation")) return 0;

  const result = await generateValidated(provider, {
    task: "links", system: LINKS_SYSTEM, schema: linksSchema, prompt: linksPrompt(items), linkItems: items.map(({ alias, kind, text, ref }) => ({ alias, kind, text, ref })),
  });
  const byAlias = new Map(items.map((i) => [i.alias, i]));
  return getDb().transaction((tx) => {
    let inserted = 0;
    for (const link of result.links) {
      const obligation = byAlias.get(link.obligation);
      const target = byAlias.get(link.target);
      // Aliases the model made up are ignored.
      if (obligation?.kind !== "obligation" || !target || target.kind === "obligation") continue;
      const amount = link.allocated_amount === null || target.kind !== "invoice_line" ? null : parseMoney(link.allocated_amount, project.currency);
      if (amount && !amount.ok) continue;
      const outcome = tx.insert(evidenceLinks).values({
        projectId, obligationId: obligation.id,
        deliveryId: target.kind === "delivery" ? target.id : null,
        acceptanceId: target.kind === "acceptance" ? target.id : null,
        invoiceLineId: target.kind === "invoice_line" ? target.id : null,
        allocatedMinor: amount?.ok && amount.minor !== lineAmounts.get(target.id) ? amount.minor : null,
        rationale: link.rationale.slice(0, 500), source: provider.external ? "llm" : "fixture",
      }).onConflictDoNothing().run();
      inserted += outcome.changes;
    }
    inputsChanged(tx, projectId);
    return inserted;
  });
}
