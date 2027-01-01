import "server-only";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { isIsoDate } from "@/lib/dates";
import { isSupportedCurrency, parseMoney } from "@/lib/money";
import { locateQuote } from "@/lib/quotes";
import { CHANGE_TYPES, EXECUTION_STATUSES, TRIGGERS, type RecordReview } from "@/lib/types";
import { getDb } from "@/server/db/client";
import { contractAmendments, contractObligations, contractVersions, documents } from "@/server/db/schema";
import { NotFoundError, UserError } from "@/server/errors";
import { getConfig } from "@/server/config";
import { getSections } from "./documents";
import { audit, inputsChanged, requireProject } from "./shared";

export const optionalDate = z.union([z.literal(""), z.string().refine(isIsoDate, "Enter a valid date")]);

export const obligationInput = z.object({
  ref: z.string().trim().min(1, "Enter a reference").max(40),
  description: z.string().trim().min(1, "Enter a description").max(400),
  trigger: z.enum(TRIGGERS),
  condition: z.string().trim().max(1000),
  amount: z.string().trim(),
  currency: z.string().refine(isSupportedCurrency, "Choose a supported currency"),
  dueDate: optionalDate,
  clause: z.string().trim().max(80),
  quote: z.string().trim().max(4000),
  changeType: z.enum(CHANGE_TYPES).optional(),
  targetObligationId: z.string().optional(),
});
export type ObligationInput = z.input<typeof obligationInput>;

export function listVersions(projectId: string) {
  return getDb().select({ version: contractVersions, filename: documents.filename, documentCreated: documents.createdAt }).from(contractVersions)
    .leftJoin(documents, eq(documents.id, contractVersions.documentId)).where(eq(contractVersions.projectId, projectId))
    .orderBy(asc(contractVersions.createdAt), asc(contractVersions.label)).all()
    .map((row) => ({ ...row.version, filename: row.filename }))
    .sort((a, b) => Number(a.kind === "amendment") - Number(b.kind === "amendment"));
}

export function listObligations(projectId: string) {
  const db = getDb();
  const changes = new Map(db.select().from(contractAmendments).where(eq(contractAmendments.projectId, projectId)).all().map((a) => [a.obligationId, a]));
  return db.select().from(contractObligations).where(eq(contractObligations.projectId, projectId))
    .orderBy(asc(contractObligations.createdAt), asc(contractObligations.ref)).all()
    .map((o) => ({ ...o, amendment: changes.get(o.id) ?? null }));
}
export type ObligationRow = ReturnType<typeof listObligations>[number];

function requireVersion(projectId: string, versionId: string) {
  const version = getDb().select().from(contractVersions).where(and(eq(contractVersions.projectId, projectId), eq(contractVersions.id, versionId))).get();
  if (!version) throw new NotFoundError("The contract version");
  return version;
}
export function requireObligation(projectId: string, obligationId: string) {
  const obligation = getDb().select().from(contractObligations).where(and(eq(contractObligations.projectId, projectId), eq(contractObligations.id, obligationId))).get();
  if (!obligation) throw new NotFoundError("The obligation");
  return obligation;
}

/** Creates an obligation, or corrects one when `obligationId` is given. A person supplied these values, so they are confirmed. */
export function saveObligation(projectId: string, versionId: string, raw: ObligationInput, obligationId?: string): string {
  requireProject(projectId);
  const version = requireVersion(projectId, versionId);
  const input = obligationInput.parse(raw);
  const isDelta = version.kind === "amendment" && input.changeType === "modifies";
  const amount = parseMoney(input.amount, input.currency);
  if (!amount.ok) throw new UserError(amount.error);
  if (!isDelta && amount.minor <= 0) throw new UserError("The amount must be greater than zero.");
  const needsTarget = version.kind === "amendment" && (input.changeType === "replaces" || input.changeType === "modifies");
  if (needsTarget) {
    if (!input.targetObligationId) throw new UserError("Choose the earlier obligation that this amendment changes.");
    if (input.targetObligationId === obligationId) throw new UserError("An obligation cannot change itself.");
    requireObligation(projectId, input.targetObligationId);
  }
  const located = input.quote && version.documentId ? locateQuote(input.quote, getSections(projectId, version.documentId)) : null;
  if (input.quote && !located) throw new UserError("That quotation was not found in the source document. Copy it exactly, or leave it blank.");
  const db = getDb();
  const clash = db.select({ id: contractObligations.id }).from(contractObligations)
    .where(and(eq(contractObligations.versionId, versionId), eq(contractObligations.ref, input.ref))).get();
  if (clash && clash.id !== obligationId) throw new UserError(`"${input.ref}" is already used in this document.`);

  return db.transaction((tx) => {
    const values = {
      ref: input.ref, description: input.description, trigger: input.trigger, condition: input.condition, amountMinor: amount.minor,
      currency: input.currency, dueDate: input.dueDate || null, clause: input.clause || null, quote: input.quote || null,
      quoteVerified: !!located, sectionId: located?.sectionId ?? null, reviewStatus: "confirmed" as const,
    };
    let id = obligationId;
    if (id) {
      const existing = requireObligation(projectId, id);
      if (existing.versionId !== versionId) throw new NotFoundError("The obligation");
      tx.update(contractObligations).set({ ...values, edited: true }).where(eq(contractObligations.id, id)).run();
    } else {
      id = tx.insert(contractObligations).values({ ...values, projectId, versionId, documentId: version.documentId, source: "manual" }).returning().get().id;
    }
    if (version.kind === "amendment") {
      const change = { changeType: input.changeType ?? ("unclear" as const), targetObligationId: needsTarget ? input.targetObligationId! : null };
      tx.insert(contractAmendments).values({ projectId, obligationId: id, ...change })
        .onConflictDoUpdate({ target: contractAmendments.obligationId, set: change }).run();
    }
    inputsChanged(tx, projectId);
    audit(tx, projectId, obligationId ? "Obligation corrected and confirmed" : "Obligation entered manually", { subjectId: id });
    return id;
  });
}

export function reviewObligation(projectId: string, obligationId: string, status: RecordReview, actor?: string): void {
  const obligation = requireObligation(projectId, obligationId);
  if (status === "confirmed" && (obligation.amountMinor === null || !obligation.currency)) {
    throw new UserError("Add the missing amount or currency before confirming these terms.");
  }
  getDb().transaction((tx) => {
    tx.update(contractObligations).set({ reviewStatus: status }).where(eq(contractObligations.id, obligationId)).run();
    inputsChanged(tx, projectId);
    audit(tx, projectId, `Obligation ${status.replace("_", " ")}`, { subjectId: obligationId, actor });
  });
}

export const executionInput = z.object({ status: z.enum(EXECUTION_STATUSES), effectiveDate: optionalDate, note: z.string().trim().max(500) });

/** Execution status is only ever set by a person. Extraction records an observation, nothing more. */
export function setExecution(projectId: string, versionId: string, raw: z.input<typeof executionInput>, actor = getConfig().operator): void {
  const input = executionInput.parse(raw);
  requireVersion(projectId, versionId);
  if (input.status === "executed" && !input.note) throw new UserError("Record how you confirmed execution, such as the signed copy you checked.");
  getDb().transaction((tx) => {
    tx.update(contractVersions).set({
      executionStatus: input.status, executionNote: input.note || null, effectiveDate: input.effectiveDate || null,
      executionSetBy: actor, executionSetAt: new Date().toISOString(),
    }).where(eq(contractVersions.id, versionId)).run();
    inputsChanged(tx, projectId);
    audit(tx, projectId, "Execution status set", { subjectId: versionId, detail: input.status, actor });
  });
}
