import type { Metadata } from "next";
import Link from "next/link";
import { ImportForm } from "@/components/import-form";
import { getDocument } from "@/server/services/documents";
import { getCsvShape, listImports } from "@/server/services/invoices";
import { orNotFound } from "../../../load";
import { Notice } from "@/components/ui";
import { getProject } from "@/server/services/projects";

export const metadata: Metadata = { title: "Import invoices" };

export default async function ImportPage({ params }: { params: Promise<{ projectId: string; documentId: string }> }) {
  const { projectId, documentId } = await params;
  const document = orNotFound(() => getDocument(projectId, documentId));
  const done = listImports(projectId).some((i) => i.documentId === documentId);
  const usable = document.category === "invoice_export" && document.parseStatus === "parsed";
  return (
    <>
      <p className="text-sm"><Link className="link" href={`/projects/${projectId}/invoices`}>All invoices</Link></p>
      <h1 className="text-xl font-semibold break-all">Import {document.filename}</h1>
      {done ? <Notice>This file has already been imported.</Notice> : !usable ? <Notice tone="caution">This document cannot be imported as invoices.</Notice>
        : <ImportForm projectId={projectId} documentId={documentId} currency={getProject(projectId).currency} {...getCsvShape(projectId, documentId)} />}
    </>
  );
}
