import "server-only";
import { createHash } from "node:crypto";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { transition, type ReviewAction } from "@/lib/review";
import { getConfig } from "@/server/config";
import { getDb } from "@/server/db/client";
import { documents, findingCitations, findingReviews, findings } from "@/server/db/schema";
import { NotFoundError, UserError } from "@/server/errors";
import { reconciliationState } from "./projects";
import { audit } from "./shared";

export type FindingRow = typeof findings.$inferSelect;

export function listFindings(projectId: string): FindingRow[] {
  return getDb().select().from(findings).where(eq(findings.projectId, projectId)).orderBy(desc(findings.isCurrent), desc(findings.differenceMinor), asc(findings.title)).all();
}

export function listCitations(projectId: string) {
  return getDb().select({ citation: findingCitations, filename: documents.filename }).from(findingCitations)
    .leftJoin(documents, eq(documents.id, findingCitations.documentId)).where(eq(findingCitations.projectId, projectId))
    .orderBy(asc(findingCitations.ordinal)).all().map((r) => ({ ...r.citation, filename: r.filename }));
}

export function getFinding(projectId: string, findingId: string) {
  const db = getDb();
  const finding = db.select().from(findings).where(and(eq(findings.projectId, projectId), eq(findings.id, findingId))).get();
  if (!finding) throw new NotFoundError("The finding");
  return {
    finding,
    citations: listCitations(projectId).filter((c) => c.findingId === findingId),
    reviews: db.select().from(findingReviews).where(and(eq(findingReviews.projectId, projectId), eq(findingReviews.findingId, findingId))).orderBy(desc(findingReviews.createdAt), desc(sql`rowid`)).all(),
  };
}

/** Identifies exactly what a reviewer was looking at, so a decision cannot land on a finding that has since changed. */
export function reviewToken(finding: FindingRow): string {
  return createHash("sha256").update(JSON.stringify([finding.basis, finding.reviewStatus, finding.isCurrent])).digest("hex").slice(0, 32);
}

/** Records a person's decision. Refused while the results are out of date, whatever the page showed. */
export function reviewFinding(projectId: string, findingId: string, action: ReviewAction, note: string, seen?: string): FindingRow {
  const { finding } = getFinding(projectId, findingId);
  if (reconciliationState(projectId).stale) throw new UserError("These results are out of date. Run the reconciliation again before deciding on this finding.");
  if (!finding.isCurrent) throw new UserError("The latest reconciliation no longer detects this finding, so it cannot be reviewed.");
  if (seen !== undefined && seen !== reviewToken(finding)) throw new UserError("This finding changed after you opened it. Reload the page and check it again.");
  let next;
  try {
    next = transition(finding.reviewStatus, action, finding.type);
  } catch (error) {
    throw new UserError(error instanceof Error ? error.message : "That action is not available.");
  }
  const reviewer = getConfig().operator;
  return getDb().transaction((tx) => {
    const updated = tx.update(findings).set({ reviewStatus: next, updatedAt: new Date().toISOString() }).where(eq(findings.id, findingId)).returning().get();
    tx.insert(findingReviews).values({ projectId, findingId, action, fromStatus: finding.reviewStatus, toStatus: next, note: note.trim().slice(0, 2000) || null, reviewer }).run();
    audit(tx, projectId, `Finding ${next.replace("_", " ")}`, { subjectId: findingId });
    return updated;
  });
}
