import "server-only";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { and, eq } from "drizzle-orm";
import type { DocumentCategory } from "@/lib/types";
import { getDb } from "@/server/db/client";
import { analysisRuns, projects } from "@/server/db/schema";
import { listObligations, listVersions, reviewObligation, setExecution } from "@/server/services/contracts";
import { addDocument } from "@/server/services/documents";
import { confirmSuggestedLinks, listAcceptance, listDelivery, listLinks, reviewEvidence } from "@/server/services/evidence";
import { beginExtraction, executeExtraction, extractableDocuments } from "@/server/services/extraction";
import { commitImport, getCsvShape } from "@/server/services/invoices";
import { createProject, deleteProject, setCoverage } from "@/server/services/projects";
import manifest from "./manifest.json";
import { FixtureProvider } from "./provider";

const FILES: [filename: string, category: DocumentCategory][] = [
  ["01-statement-of-work.pdf", "contract"],
  ["02-change-order-1.docx", "amendment"],
  ["03-change-order-2.docx", "amendment"],
  ["04-change-order-3.docx", "amendment"],
  ["05-change-order-4.docx", "amendment"],
  ["06-delivery-log.txt", "delivery"],
  ["07-acceptance-correspondence.txt", "acceptance"],
  ["08-invoice-export.csv", "invoice_export"],
  ["09-invoice-export-refresh.csv", "invoice_export"],
];
export const DEMO_REVIEWER = "Simulated reviewer (demo)";

export function findDemoProject() {
  return getDb().select().from(projects).where(eq(projects.isDemo, true)).get();
}

/**
 * Builds the demo through the same services that real files use. Only the model call is replaced.
 * Review decisions are pre-filled and attributed to a simulated reviewer. CO-4 is left open because its approval is ambiguous.
 */
export async function loadDemoProject(): Promise<string> {
  const existing = findDemoProject();
  if (existing) return existing.id;
  const project = createProject({
    customerName: "Acme Corporation", name: "Acme Customer Portal Redevelopment", currency: "USD", contractValue: "100000.00",
    periodStart: "2026-02-01", periodEnd: "2026-09-30",
  }, true);
  try {
    for (const [filename, category] of FILES) {
      const bytes = new Uint8Array(await fs.readFile(path.join(/* turbopackIgnore: true */ process.cwd(), "demo", "acme", filename)));
      if (createHash("sha256").update(bytes).digest("hex") !== (manifest as Record<string, string>)[filename]) {
        throw new Error(`Demo file ${filename} has changed. Run "npm run demo:build".`);
      }
      const document = await addDocument(project.id, { filename, bytes, category }, { isFixture: true });
      if (category === "invoice_export") commitImport(project.id, document.id, getCsvShape(project.id, document.id).mapping);
    }
    const provider = new FixtureProvider();
    const ids = extractableDocuments(project.id).map((d) => d.id);
    const run = beginExtraction(project.id, provider, ids, { authorized: false, actor: DEMO_REVIEWER });
    await executeExtraction(project.id, run.id, provider, ids);
    const finished = getDb().select().from(analysisRuns).where(and(eq(analysisRuns.projectId, project.id), eq(analysisRuns.id, run.id))).get();
    if (finished?.status !== "succeeded") throw new Error("The demo fixtures could not be processed.");

    for (const version of listVersions(project.id)) {
      if (version.label.includes("CO-4")) continue;
      setExecution(project.id, version.id, {
        status: "executed", effectiveDate: version.effectiveDate ?? "", note: "Simulated check: both signature lines are complete in the demo document.",
      }, DEMO_REVIEWER);
    }
    for (const o of listObligations(project.id)) if (o.ref !== "CO-4") reviewObligation(project.id, o.id, "confirmed", DEMO_REVIEWER);
    for (const d of listDelivery(project.id)) if (/^(M\d|CO-[23]) /.test(d.title)) reviewEvidence(project.id, "delivery", d.id, "confirmed", DEMO_REVIEWER);
    for (const a of listAcceptance(project.id)) if (a.decision === "accepted") reviewEvidence(project.id, "acceptance", a.id, "confirmed", DEMO_REVIEWER);
    const open = new Set(listObligations(project.id).filter((o) => o.ref === "CO-4").map((o) => o.id));
    confirmSuggestedLinks(project.id, listLinks(project.id).filter((l) => !open.has(l.obligationId)).map((l) => l.id), DEMO_REVIEWER);
    setCoverage(project.id, {
      status: "complete", start: "2026-02-01", end: "2026-09-30", note: "Simulated attestation: the two demo exports contain every invoice and credit note in the period.",
    }, DEMO_REVIEWER);
    return project.id;
  } catch (error) {
    await deleteProject(project.id);
    throw error;
  }
}

export async function resetDemoProject(projectId: string): Promise<string> {
  if (findDemoProject()?.id !== projectId) throw new Error("Only the demo project can be reset.");
  await deleteProject(projectId);
  return loadDemoProject();
}
