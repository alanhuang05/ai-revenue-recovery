import { csvCell } from "@/lib/invoice-csv";
import { FINDING_LABEL, REVIEW_LABEL } from "@/lib/labels";
import { toDecimalString } from "@/lib/money";
import { isMonetary } from "@/lib/review";
import { NotFoundError } from "@/server/errors";
import { listCitations, listFindings } from "@/server/services/findings";
import { getProject, reconciliationState } from "@/server/services/projects";

export const dynamic = "force-dynamic";

export async function GET(_: Request, { params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  let project;
  try {
    project = getProject(projectId);
  } catch (error) {
    if (error instanceof NotFoundError) return new Response(error.message, { status: 404 });
    throw error;
  }
  const { run, stale } = reconciliationState(projectId, project);
  // Refused, not marked: a CSV is usually opened far away from any warning shown here.
  if (!run) return new Response("This project has not been reconciled, so there are no findings to export.", { status: 409, headers: { "cache-control": "no-store" } });
  if (stale) return new Response("The findings are out of date. Run the reconciliation again, then export.", { status: 409, headers: { "cache-control": "no-store" } });
  const { currency } = project;
  const citations = Map.groupBy(listCitations(projectId), (c) => c.findingId);
  const amount = (minor: number | null) => (minor === null ? "" : toDecimalString(minor, currency));
  const rows = [
    ["type", "title", "review_status", "counts_as_missed_billing", "currency", "expected_amount", "invoiced_amount", "difference_or_amount_at_issue", "missing_information", "recommended_action", "sources", "reconciled_at", "data"],
    ...listFindings(projectId).filter((f) => f.isCurrent).map((f) => [
      FINDING_LABEL[f.type], f.title, REVIEW_LABEL[f.reviewStatus], isMonetary(f.type) && f.reviewStatus !== "dismissed" ? "yes" : "no", currency, amount(f.expectedMinor), amount(f.invoicedMinor), amount(f.differenceMinor),
      f.missing.join(" "), f.recommendedAction, (citations.get(f.id) ?? []).map((c) => [c.filename, c.location].filter(Boolean).join(", ")).join("; "),
      run.createdAt, project.isDemo ? "Synthetic demonstration data" : "Project records",
    ]),
  ];
  return new Response(`\ufeff${rows.map((r) => r.map(csvCell).join(",")).join("\r\n")}\r\n`, {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${project.isDemo ? "quorent-demo-findings" : "quorent-findings"}.csv"`, "cache-control": "no-store" },
  });
}
