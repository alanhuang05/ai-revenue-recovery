import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { getConfig } from "@/server/config";
import { getDb, type Db } from "@/server/db/client";
import { auditEvents, projects } from "@/server/db/schema";
import { NotFoundError } from "@/server/errors";

export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0] | Db;
export type Project = typeof projects.$inferSelect;

export function requireProject(projectId: string, tx: Tx = getDb()): Project {
  const project = tx.select().from(projects).where(eq(projects.id, projectId)).get();
  if (!project) throw new NotFoundError("The project");
  return project;
}

/** Detail must describe the action, never quote a document. */
export function audit(tx: Tx, projectId: string, action: string, options: { subjectId?: string; detail?: string; actor?: string } = {}): void {
  tx.insert(auditEvents).values({ projectId, action, actor: options.actor ?? getConfig().operator, subjectId: options.subjectId, detail: options.detail }).run();
}

/** Marks earlier reconciliation results as out of date. */
export function inputsChanged(tx: Tx, projectId: string): void {
  tx.update(projects).set({ inputsVersion: sql`${projects.inputsVersion} + 1`, updatedAt: new Date().toISOString() })
    .where(and(eq(projects.id, projectId))).run();
}
