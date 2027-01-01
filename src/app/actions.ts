"use server";

import { revalidatePath } from "next/cache";
import { redirect, unstable_rethrow } from "next/navigation";
import { after } from "next/server";
import { ZodError } from "zod";
import { loadDemoProject, resetDemoProject } from "@/demo/load";
import type { ColumnMapping } from "@/lib/invoice-csv";
import type { ReviewAction } from "@/lib/review";
import { REVIEW_ACTIONS } from "@/lib/review";
import { LINK_STATUSES, RECORD_REVIEW, type LinkStatus, type RecordReview } from "@/lib/types";
import { UserError } from "@/server/errors";
import { createLiveProvider, getProviderStatus } from "@/server/llm";
import * as contracts from "@/server/services/contracts";
import { deleteDocument } from "@/server/services/documents";
import * as evidence from "@/server/services/evidence";
import { beginExtraction, executeExtraction } from "@/server/services/extraction";
import { getFinding, reviewFinding } from "@/server/services/findings";
import * as invoices from "@/server/services/invoices";
import * as projects from "@/server/services/projects";
import { runReconciliation } from "@/server/services/reconciliation";
import type { ActionState } from "./action-state";

const text = (data: FormData, key: string) => {
  const value = data.get(key);
  return typeof value === "string" ? value : "";
};

function explain(error: unknown): string {
  if (error instanceof UserError) return error.message;
  if (error instanceof ZodError) return error.issues[0]?.message ?? "Check the values you entered.";
  // The error type is enough to investigate. Messages could contain customer data.
  console.error("Action failed:", error instanceof Error ? error.name : "unknown error");
  return "Something went wrong and nothing was saved. Try again.";
}

async function perform(work: () => unknown, message?: string): Promise<ActionState> {
  try {
    const result = await work();
    revalidatePath("/", "layout");
    return { ok: true, message: typeof result === "string" ? result : message };
  } catch (error) {
    // A redirect arrives here as an exception. The navigation must still pick up what changed.
    revalidatePath("/", "layout");
    unstable_rethrow(error);
    return { ok: false, error: explain(error) };
  }
}

export async function loadDemo(): Promise<ActionState> {
  return perform(async () => redirect(`/projects/${await loadDemoProject()}`));
}
export async function resetDemo(_: ActionState, data: FormData): Promise<ActionState> {
  return perform(async () => redirect(`/projects/${await resetDemoProject(text(data, "projectId"))}`));
}
export async function createProject(_: ActionState, data: FormData): Promise<ActionState> {
  return perform(() => {
    const project = projects.createProject({
      customerName: text(data, "customerName"), name: text(data, "name"), currency: text(data, "currency"),
      contractValue: text(data, "contractValue"), periodStart: text(data, "periodStart"), periodEnd: text(data, "periodEnd"),
    });
    redirect(`/projects/${project.id}/documents`);
  });
}
export async function removeProject(_: ActionState, data: FormData): Promise<ActionState> {
  return perform(async () => {
    await projects.deleteProject(text(data, "projectId"));
    revalidatePath("/", "layout");
    redirect("/dashboard");
  });
}
export async function removeDocument(_: ActionState, data: FormData): Promise<ActionState> {
  return perform(() => deleteDocument(text(data, "projectId"), text(data, "documentId")), "Document removed.");
}

export async function startExtraction(_: ActionState, data: FormData): Promise<ActionState> {
  return perform(() => {
    const projectId = text(data, "projectId");
    if (projects.getProject(projectId).isDemo) throw new UserError("The demo project uses fixture data. Create a new assessment to run live extraction.");
    const status = getProviderStatus();
    const provider = createLiveProvider();
    if (!provider || !status.available) throw new UserError("No model provider is configured. You can enter obligations and evidence by hand.");
    // The operator authorised the provider and model shown on the page, and nothing else.
    if (text(data, "provider") !== `${status.name}/${status.model}`) throw new UserError("The model configuration has changed. Reload the page and authorise again.");
    const ids = data.getAll("documentIds").map(String);
    const run = beginExtraction(projectId, provider, ids, { authorized: data.get("authorized") === "on" });
    after(() => executeExtraction(projectId, run.id, provider, ids));
  }, "Extraction started.");
}

export async function saveObligation(_: ActionState, data: FormData): Promise<ActionState> {
  return perform(() => {
    contracts.saveObligation(text(data, "projectId"), text(data, "versionId"), {
      ref: text(data, "ref"), description: text(data, "description"), trigger: text(data, "trigger") as never, condition: text(data, "condition"),
      amount: text(data, "amount"), currency: text(data, "currency"), dueDate: text(data, "dueDate"), clause: text(data, "clause"), quote: text(data, "quote"),
      changeType: (text(data, "changeType") || undefined) as never, targetObligationId: text(data, "targetObligationId") || undefined,
    }, text(data, "obligationId") || undefined);
  }, "Saved and confirmed.");
}
const recordReview = (data: FormData): RecordReview => {
  const status = text(data, "status") as RecordReview;
  if (!RECORD_REVIEW.includes(status)) throw new UserError("Choose a valid status.");
  return status;
};
export async function reviewObligation(_: ActionState, data: FormData): Promise<ActionState> {
  return perform(() => contracts.reviewObligation(text(data, "projectId"), text(data, "obligationId"), recordReview(data)));
}
export async function setExecution(_: ActionState, data: FormData): Promise<ActionState> {
  return perform(() => contracts.setExecution(text(data, "projectId"), text(data, "versionId"), {
    status: text(data, "status") as never, effectiveDate: text(data, "effectiveDate"), note: text(data, "note"),
  }), "Execution status saved.");
}

const evidenceKind = (data: FormData): evidence.EvidenceKind => (text(data, "kind") === "delivery" ? "delivery" : "acceptance");
export async function saveEvidence(_: ActionState, data: FormData): Promise<ActionState> {
  return perform(() => {
    const common = { title: text(data, "title"), date: text(data, "date"), documentId: text(data, "documentId"), quote: text(data, "quote") };
    const input = evidenceKind(data) === "delivery"
      ? { kind: "delivery" as const, ...common, status: text(data, "deliveryStatus") as never, scope: text(data, "scope") as never }
      : { kind: "acceptance" as const, ...common, decision: text(data, "decision") as never, acceptedBy: text(data, "acceptedBy") };
    evidence.saveEvidence(text(data, "projectId"), input, text(data, "evidenceId") || undefined);
  }, "Saved and confirmed.");
}
export async function reviewEvidence(_: ActionState, data: FormData): Promise<ActionState> {
  return perform(() => evidence.reviewEvidence(text(data, "projectId"), evidenceKind(data), text(data, "evidenceId"), recordReview(data)));
}
export async function linkEvidence(_: ActionState, data: FormData): Promise<ActionState> {
  return perform(() => {
    if (!text(data, "obligationId")) throw new UserError("Choose an obligation.");
    evidence.linkEvidence(text(data, "projectId"), text(data, "obligationId"), evidenceKind(data), text(data, "evidenceId"));
  }, "Linked.");
}
export async function setLinkStatus(_: ActionState, data: FormData): Promise<ActionState> {
  return perform(() => {
    const status = text(data, "status") as LinkStatus;
    if (!LINK_STATUSES.includes(status)) throw new UserError("Choose a valid status.");
    evidence.setLinkStatus(text(data, "projectId"), text(data, "linkId"), status);
  });
}
export async function matchLine(_: ActionState, data: FormData): Promise<ActionState> {
  return perform(() => {
    const amounts = data.getAll("splitAmount").map(String);
    const matches = data.getAll("obligationId").map((id, index) => ({ obligationId: String(id), amount: amounts[index] ?? "" }));
    evidence.matchLine(text(data, "projectId"), text(data, "lineId"), matches, data.get("unrelated") === "on");
  }, "Match saved.");
}
export async function suggestMatches(_: ActionState, data: FormData): Promise<ActionState> {
  return perform(() => {
    const count = evidence.suggestLineMatches(text(data, "projectId"));
    return count ? `${count} ${count === 1 ? "match" : "matches"} suggested. Review each one.` : "No further lines name exactly one obligation.";
  });
}

export async function previewImport(projectId: string, documentId: string, mapping: ColumnMapping): Promise<{ ok: true; preview: invoices.ImportPreview } | { ok: false; error: string }> {
  try {
    return { ok: true, preview: invoices.previewImport(projectId, documentId, mapping) };
  } catch (error) {
    return { ok: false, error: explain(error) };
  }
}
export async function commitImport(projectId: string, documentId: string, mapping: ColumnMapping): Promise<ActionState> {
  return perform(() => {
    invoices.commitImport(projectId, documentId, mapping);
    redirect(`/projects/${projectId}/invoices`);
  });
}
export async function acknowledgeImport(_: ActionState, data: FormData): Promise<ActionState> {
  return perform(() => invoices.acknowledgeImport(text(data, "projectId"), text(data, "importId"), text(data, "note")), "Recorded.");
}
export async function updateLine(_: ActionState, data: FormData): Promise<ActionState> {
  return perform(() => invoices.updateLine(text(data, "projectId"), text(data, "lineId"), {
    description: text(data, "description"), amount: text(data, "amount"), status: text(data, "status") as never, excluded: data.get("excluded") === "on",
  }), "Line corrected.");
}
export async function setCoverage(_: ActionState, data: FormData): Promise<ActionState> {
  return perform(() => projects.setCoverage(text(data, "projectId"), {
    status: text(data, "status") as never, start: text(data, "start"), end: text(data, "end"), note: text(data, "note"),
  }), "Coverage saved.");
}

/** Back to the page that asked for the run, if it still exists. */
function afterReconciling(projectId: string, returnTo: string): string {
  if (returnTo === "report" || returnTo === "") return returnTo || "findings";
  try {
    return `findings/${getFinding(projectId, returnTo).finding.id}`;
  } catch {
    return "findings";
  }
}
export async function reconcileProject(_: ActionState, data: FormData): Promise<ActionState> {
  return perform(() => {
    const projectId = text(data, "projectId");
    runReconciliation(projectId);
    revalidatePath("/", "layout");
    redirect(`/projects/${projectId}/${afterReconciling(projectId, text(data, "returnTo"))}`);
  });
}
export async function decideFinding(_: ActionState, data: FormData): Promise<ActionState> {
  return perform(() => {
    const action = text(data, "decision") as ReviewAction;
    if (!REVIEW_ACTIONS.includes(action)) throw new UserError("Choose a decision.");
    reviewFinding(text(data, "projectId"), text(data, "findingId"), action, text(data, "note"), text(data, "seen"));
  }, "Decision recorded.");
}
