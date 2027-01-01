import type { Metadata } from "next";
import { ProjectTabs } from "@/components/project-tabs";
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
    <>
      <div className="no-print border-b border-line bg-white">
        <div className="mx-auto max-w-6xl px-4 pt-5 sm:px-6">
          <p className="text-sm text-muted">{project.customerName}</p>
          <p className="mb-3 font-serif text-2xl font-medium text-navy">{project.name}</p>
          {project.isDemo && (
            <p className="mb-3 rounded-sm bg-[#e9ecf1] px-3 py-2 text-sm"><strong>Demo project.</strong> Synthetic documents with prepared extraction results. No model was used. Review decisions already made are simulated.</p>
          )}
          <ProjectTabs base={`/projects/${projectId}`} />
        </div>
      </div>
      <main className="print-plain mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">{children}</main>
    </>
  );
}
