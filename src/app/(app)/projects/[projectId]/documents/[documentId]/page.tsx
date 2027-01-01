import type { Metadata } from "next";
import { BackLink, Empty, PageHeader, Panel } from "@/components/ui";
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
      <BackLink href={`/projects/${projectId}/documents`}>All documents</BackLink>
      <PageHeader title={<span className="break-all">{document.filename}</span>} description={`${CATEGORY_LABEL[document.category]}. This is the text read from the file. Layout and images are not shown.`} />
      <Panel flush>
        {sections.length === 0 ? <Empty title="No text could be read">{document.parseMessage}</Empty> : sections.map((s) => (
          <section key={s.id} id={s.id} className="border-b border-line scroll-mt-32 px-4 py-6 transition-colors last:border-0 target:bg-tint sm:px-8 lg:scroll-mt-4">
            <h2 className="mb-2 text-[13px] font-semibold text-muted">{s.label}</h2>
            <pre tabIndex={document.extension === "csv" ? 0 : undefined} className={`${document.extension === "csv" ? "overflow-x-auto font-mono text-[13px] leading-6" : "max-w-3xl font-sans text-[15px] whitespace-pre-wrap"}`}>{s.text}</pre>
          </section>
        ))}
      </Panel>
    </>
  );
}
