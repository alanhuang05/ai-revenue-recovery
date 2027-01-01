import "server-only";
import { createHash } from "node:crypto";
import { and, asc, eq } from "drizzle-orm";
import type { DocumentCategory } from "@/lib/types";
import { getConfig } from "@/server/config";
import { getDb, purgeDeleted } from "@/server/db/client";
import { analysisRuns, contractVersions, documents, documentSections } from "@/server/db/schema";
import { NotFoundError, UserError } from "@/server/errors";
import { parseDocument } from "@/server/parsing/parse";
import { cleanFilename, validateUpload } from "@/server/parsing/validate";
import { removeFile, saveFile } from "@/server/storage";
import { audit, inputsChanged, requireProject } from "./shared";

export type DocumentRow = typeof documents.$inferSelect;

export async function addDocument(
  projectId: string,
  input: { filename: string; bytes: Uint8Array; category: DocumentCategory },
  options: { isFixture?: boolean } = {},
): Promise<DocumentRow> {
  requireProject(projectId);
  const db = getDb();
  const filename = cleanFilename(input.filename);
  const extension = await validateUpload(filename, input.bytes, getConfig().maxUploadBytes);
  if (input.category === "invoice_export" && extension !== "csv") throw new UserError("Invoice exports must be CSV files.");
  if (input.category !== "invoice_export" && extension === "csv") throw new UserError("CSV files can only be uploaded as an invoice export.");
  const sha256 = createHash("sha256").update(input.bytes).digest("hex");
  const existing = db.select({ filename: documents.filename }).from(documents).where(and(eq(documents.projectId, projectId), eq(documents.sha256, sha256))).get();
  if (existing) throw new UserError(`This file is already in the project as "${existing.filename}".`);

  const storageKey = `${crypto.randomUUID()}.${extension}`;
  await saveFile(projectId, storageKey, input.bytes);
  let sections: { label: string; text: string }[] = [];
  let parseMessage: string | null = null;
  let parseStatus: "parsed" | "failed" = "parsed";
  try {
    const parsed = await parseDocument(extension, input.bytes);
    sections = parsed.sections;
    parseMessage = parsed.warning;
  } catch (error) {
    parseStatus = "failed";
    parseMessage = error instanceof UserError ? error.message : "The file could not be read.";
  }
  try {
    return db.transaction((tx) => {
      const document = tx.insert(documents).values({
        projectId, filename, category: input.category, extension, sizeBytes: input.bytes.length, sha256, storageKey,
        parseStatus, parseMessage, isFixture: options.isFixture ?? false,
      }).returning().get();
      for (const [ordinal, section] of sections.entries()) {
        tx.insert(documentSections).values({ projectId, documentId: document.id, ordinal, label: section.label, text: section.text }).run();
      }
      // A contract or amendment gets a version straight away so that obligations can be entered by hand.
      if (input.category === "contract" || input.category === "amendment") {
        tx.insert(contractVersions).values({
          projectId, documentId: document.id, kind: input.category === "contract" ? "original" : "amendment",
          label: filename.replace(/\.[^.]+$/, ""),
        }).run();
      }
      inputsChanged(tx, projectId);
      audit(tx, projectId, "Document uploaded", { subjectId: document.id, detail: input.category });
      return document;
    });
  } catch (error) {
    await removeFile(projectId, storageKey);
    throw error;
  }
}

export function listDocuments(projectId: string): DocumentRow[] {
  return getDb().select().from(documents).where(eq(documents.projectId, projectId)).orderBy(asc(documents.createdAt), asc(documents.filename)).all();
}

export function getDocument(projectId: string, documentId: string): DocumentRow {
  const document = getDb().select().from(documents).where(and(eq(documents.projectId, projectId), eq(documents.id, documentId))).get();
  if (!document) throw new NotFoundError("The document");
  return document;
}

export function getSections(projectId: string, documentId: string) {
  return getDb().select().from(documentSections)
    .where(and(eq(documentSections.projectId, projectId), eq(documentSections.documentId, documentId)))
    .orderBy(asc(documentSections.ordinal)).all();
}

/** Deletes the file and everything derived from it: text, obligations, evidence, invoices, links and citations. */
export async function deleteDocument(projectId: string, documentId: string): Promise<void> {
  const document = getDocument(projectId, documentId);
  const running = getDb().select({ id: analysisRuns.id }).from(analysisRuns)
    .where(and(eq(analysisRuns.projectId, projectId), eq(analysisRuns.status, "running"))).get();
  if (running) throw new UserError("Wait for the current extraction to finish before removing documents.");
  await removeFile(projectId, document.storageKey);
  getDb().transaction((tx) => {
    tx.delete(documents).where(and(eq(documents.projectId, projectId), eq(documents.id, documentId))).run();
    inputsChanged(tx, projectId);
    audit(tx, projectId, "Document and derived data deleted", { subjectId: documentId, detail: document.category });
  });
  purgeDeleted();
}
