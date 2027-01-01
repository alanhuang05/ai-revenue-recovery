import { csvCell } from "@/lib/invoice-csv";
import { FINDING_LABEL, REVIEW_LABEL } from "@/lib/labels";
import { toDecimalString } from "@/lib/money";
import { isMonetary } from "@/lib/review";
import { NotFoundError } from "@/server/errors";
import { listCitations, listFindings } from "@/server/services/findings";
import { getProject } from "@/server/services/projects";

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
  const { currency } = project;
  const citations = Map.groupBy(listCitations(projectId), (c) => c.findingId);
  const amount = (minor: number | null) => (minor === null ? "" : toDecimalString(minor, currency));
  const rows = [
    ["type", "title", "review_status", "counts_as_missed_billing", "currency", "expected_amount", "invoiced_amount", "difference_or_amount_at_issue", "missing_information", "recommended_action", "sources"],
    ...listFindings(projectId).filter((f) => f.isCurrent).map((f) => [
      FINDING_LABEL[f.type], f.title, REVIEW_LABEL[f.reviewStatus], isMonetary(f.type) && f.reviewStatus !== "dismissed" ? "yes" : "no", currency, amount(f.expectedMinor), amount(f.invoicedMinor), amount(f.differenceMinor),
      f.missing.join(" "), f.recommendedAction, (citations.get(f.id) ?? []).map((c) => [c.filename, c.location].filter(Boolean).join(", ")).join("; "),
    ]),
  ];
  return new Response(`\ufeff${rows.map((r) => r.map(csvCell).join(",")).join("\r\n")}\r\n`, {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="revenuelens-findings.csv"', "cache-control": "no-store" },
  });
}
