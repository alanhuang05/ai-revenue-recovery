import "server-only";
import { and, count, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { isIsoDate } from "@/lib/dates";
import { isSupportedCurrency, parseMoney } from "@/lib/money";
import { totalFindings, type FindingTotals } from "@/lib/review";
import { COVERAGE_STATUSES } from "@/lib/types";
import { getDb, purgeDeleted } from "@/server/db/client";
import { analysisRuns, auditEvents, documents, findings, projects } from "@/server/db/schema";
import { UserError } from "@/server/errors";
import { removeProjectFiles } from "@/server/storage";
import { audit, inputsChanged, requireProject, type Project } from "./shared";

const isoDate = z.string().refine(isIsoDate, "Enter a valid date");
export const projectInput = z.object({
  customerName: z.string().trim().min(1, "Enter the customer name").max(160),
  name: z.string().trim().min(1, "Enter the project name").max(160),
  currency: z.string().refine(isSupportedCurrency, "Choose a supported currency"),
  contractValue: z.string().trim().min(1, "Enter the contract value"),
  periodStart: isoDate,
  periodEnd: isoDate,
}).refine((v) => v.periodStart <= v.periodEnd, { message: "The period must end after it starts", path: ["periodEnd"] });

export function createProject(raw: z.input<typeof projectInput>, isDemo = false): Project {
  const input = projectInput.parse(raw);
  const value = parseMoney(input.contractValue, input.currency);
  if (!value.ok || value.minor < 0) throw new UserError(value.ok ? "Contract value cannot be negative." : value.error);
  return getDb().transaction((tx) => {
    const project = tx.insert(projects).values({
      customerName: input.customerName, name: input.name, currency: input.currency, contractValueMinor: value.minor,
      periodStart: input.periodStart, periodEnd: input.periodEnd, isDemo,
    }).returning().get();
    audit(tx, project.id, isDemo ? "Demo project loaded" : "Project created");
    return project;
  });
}

export function getProject(projectId: string): Project {
  return requireProject(projectId);
}

export type ProjectListItem = Project & { totals: FindingTotals; documentCount: number; lastRunAt: string | null; stale: boolean };

export function listProjects(): ProjectListItem[] {
  const db = getDb();
  const all = db.select().from(projects).orderBy(desc(projects.updatedAt)).all();
  const allFindings = Map.groupBy(db.select({
    projectId: findings.projectId, type: findings.type, reviewStatus: findings.reviewStatus,
    differenceMinor: findings.differenceMinor, isCurrent: findings.isCurrent,
  }).from(findings).all(), (f) => f.projectId);
  const docs = new Map(db.select({ id: documents.projectId, n: count() }).from(documents).groupBy(documents.projectId).all().map((r) => [r.id, r.n]));
  return all.map((project) => {
    const { run, stale } = reconciliationState(project.id, project);
    return {
      ...project, totals: totalFindings(allFindings.get(project.id) ?? []), documentCount: docs.get(project.id) ?? 0,
      lastRunAt: run?.createdAt ?? null, stale,
    };
  });
}

/** Just enough to draw the navigation. */
export function listProjectNames() {
  return getDb().select({ id: projects.id, name: projects.name, customerName: projects.customerName, isDemo: projects.isDemo }).from(projects).orderBy(desc(projects.updatedAt)).all();
}

export function latestReconciliation(projectId: string) {
  return getDb().select().from(analysisRuns)
    .where(and(eq(analysisRuns.projectId, projectId), eq(analysisRuns.kind, "reconciliation"), eq(analysisRuns.status, "succeeded")))
    .orderBy(desc(analysisRuns.createdAt), desc(sql`rowid`)).limit(1).get();
}

/** The single check for whether findings still describe the project's records. Every page, export and decision uses it. */
export function reconciliationState(projectId: string, project: Project = requireProject(projectId)) {
  const run = latestReconciliation(projectId);
  return { run, stale: !!run && run.inputsVersion !== project.inputsVersion };
}

export const coverageInput = z.object({
  status: z.enum(COVERAGE_STATUSES),
  start: z.union([isoDate, z.literal("")]),
  end: z.union([isoDate, z.literal("")]),
  note: z.string().trim().max(500),
});

export function setCoverage(projectId: string, raw: z.input<typeof coverageInput>, actor?: string): void {
  const input = coverageInput.parse(raw);
  if (input.status === "complete" && (!input.start || !input.end)) throw new UserError("State the dates the export covers before attesting that it is complete.");
  if (input.start && input.end && input.start > input.end) throw new UserError("Coverage must end after it starts.");
  getDb().transaction((tx) => {
    requireProject(projectId, tx);
    tx.update(projects).set({ coverageStatus: input.status, coverageStart: input.start || null, coverageEnd: input.end || null, coverageNote: input.note || null })
      .where(eq(projects.id, projectId)).run();
    inputsChanged(tx, projectId);
    audit(tx, projectId, "Invoice coverage set", { detail: input.status, actor });
  });
}

export async function deleteProject(projectId: string): Promise<void> {
  requireProject(projectId);
  await removeProjectFiles(projectId);
  getDb().delete(projects).where(eq(projects.id, projectId)).run();
  purgeDeleted();
}

export function listAudit(projectId: string, limit = 50) {
  return getDb().select().from(auditEvents).where(eq(auditEvents.projectId, projectId)).orderBy(desc(auditEvents.createdAt)).limit(limit).all();
}
