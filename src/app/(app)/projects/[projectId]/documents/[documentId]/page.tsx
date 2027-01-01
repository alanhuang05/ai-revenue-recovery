import type { Metadata } from "next";
import Link from "next/link";
import { Empty, Panel } from "@/components/ui";
import { CATEGORY_LABEL } from "@/lib/labels";
import { getDocument, getSections } from "@/server/services/documents";
import { orNotFound } from "../../load";

export const metadata: Metadata = { title: "Document text" };

export default async function DocumentText({ params }: { params: Promise<{ projectId: string; documentId: string }> }) {
  const { projectId, documentId } = await params;
  const document = orNotFound(() => getDocument(projectId, documentId));
  const sections = getSections(projectId, documentId);
  return (
    <>
      <p className="text-sm"><Link className="link" href={`/projects/${projectId}/documents`}>All documents</Link></p>
      <div>
        <h1 className="text-xl font-semibold break-all">{document.filename}</h1>
        <p className="text-sm text-muted">{CATEGORY_LABEL[document.category]}. This is the text read from the file. Layout and images are not shown.</p>
      </div>
      <Panel flush>
        {sections.length === 0 ? <Empty title="No text could be read">{document.parseMessage}</Empty> : sections.map((s) => (
          <section key={s.id} id={s.id} className="border-b border-line px-5 py-5 last:border-0 target:bg-caution-tint">
            <h2 className="mb-2 text-[13px] font-semibold text-muted">{s.label}</h2>
            <pre className={`font-sans text-[15px] ${document.extension === "csv" ? "overflow-x-auto" : "max-w-3xl whitespace-pre-wrap"}`}>{s.text}</pre>
          </section>
        ))}
      </Panel>
    </>
  );
}
