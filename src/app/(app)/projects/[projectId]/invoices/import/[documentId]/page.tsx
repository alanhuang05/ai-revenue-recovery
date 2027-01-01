import type { Metadata } from "next";
import { ImportForm } from "@/components/import-form";
import { getDocument } from "@/server/services/documents";
import { getCsvShape, listImports } from "@/server/services/invoices";
import { orNotFound } from "../../../load";
import { BackLink, Notice, PageHeader } from "@/components/ui";
import { getProject } from "@/server/services/projects";

export const metadata: Metadata = { title: "Import invoices" };

export default async function ImportPage({ params }: { params: Promise<{ projectId: string; documentId: string }> }) {
  const { projectId, documentId } = await params;
  const document = orNotFound(() => getDocument(projectId, documentId));
  const done = listImports(projectId).some((i) => i.documentId === documentId);
  const usable = document.category === "invoice_export" && document.parseStatus === "parsed";
  return (
    <>
      <BackLink href={`/projects/${projectId}/invoices`}>All invoices</BackLink>
      <PageHeader title={<span className="break-all">Import {document.filename}</span>} description="One row per invoice line, with a header row. Include credit notes, drafts and voids. Use amounts before tax if contract amounts exclude tax." />
      {done ? <Notice>This file has already been imported.</Notice> : !usable ? <Notice tone="caution">This document cannot be imported as invoices.</Notice>
        : <ImportForm projectId={projectId} documentId={documentId} currency={getProject(projectId).currency} {...getCsvShape(projectId, documentId)} />}
    </>
  );
}
