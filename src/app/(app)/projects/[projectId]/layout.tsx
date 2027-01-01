import type { Metadata } from "next";
import { Tag } from "@/components/ui";
import { getProject } from "@/server/services/projects";
import { orNotFound } from "./load";

type Props = { params: Promise<{ projectId: string }>; children: React.ReactNode };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { projectId } = await params;
  const { name } = orNotFound(() => getProject(projectId));
  return { title: { default: name, template: `%s | ${name}` } };
}

export default async function ProjectLayout({ params, children }: Props) {
  const { projectId } = await params;
  const project = orNotFound(() => getProject(projectId));
  return (
    <main className="print-plain mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-8 sm:py-9">
      {project.isDemo && (
        <div className="no-print flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
          <Tag>Demo project</Tag>
          <p>Synthetic documents with prepared extraction results. No model was used. Review decisions already made are simulated.</p>
        </div>
      )}
      {children}
    </main>
  );
}
