import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { GET as exportCsv } from "@/app/api/projects/[projectId]/report.csv/route";
import { loadDemoProject } from "@/demo/load";
import { countsTowardsTotals, portfolioTotals } from "@/lib/portfolio";
import { checksBeforeReconciling } from "@/lib/readiness";
import { totalFindings } from "@/lib/review";
import { getDb } from "@/server/db/client";
import { analysisRuns, findings, projects, type DocCategory } from "@/server/db/schema";
import { listObligations, listVersions, saveObligation, setExecution, type ObligationInput } from "@/server/services/contracts";
import { addDocument, deleteDocument } from "@/server/services/documents";
import { linkEvidence, listAcceptance, listLinks, matchLine, reviewEvidence, saveEvidence, setLinkStatus } from "@/server/services/evidence";
import { getFinding, listFindings, reviewFinding, reviewToken } from "@/server/services/findings";
import { commitImport, getCsvShape, listInvoices, updateLine } from "@/server/services/invoices";
import { createProject, deleteProject, listProjects, reconciliationState, setCoverage } from "@/server/services/projects";
import { readiness } from "@/server/services/readiness";
import { runReconciliation } from "@/server/services/reconciliation";

const QUOTE = "Milestone M1, Build. Fee: $10,000.00, billable on written acceptance.";
const ACCEPT = "We accept Milestone M1 as complete.";
const LATER = "Jo confirmed again that Milestone M1 is accepted.";
const HEAD = "invoice_number,invoice_date,line_description,amount,currency,status\n";
const terms = (extra: Partial<ObligationInput> = {}): ObligationInput =>
  ({ ref: "M1", description: "Build", trigger: "acceptance", condition: "Acceptance", amount: "10000", currency: "USD", dueDate: "", clause: "", quote: QUOTE, ...extra });
const acceptance = (documentId: string, extra: object = {}) =>
  ({ kind: "acceptance" as const, title: "M1 accepted", date: "2026-03-01", documentId, quote: ACCEPT, decision: "accepted" as const, acceptedBy: "Jo", ...extra });
const COVER = { status: "complete" as const, start: "2026-01-01", end: "2026-06-30", note: "" };

let id: string;
let ids: Awaited<ReturnType<typeof build>>;
const upload = (project: string, category: DocCategory, filename: string, text: string) => addDocument(project, { filename, bytes: new TextEncoder().encode(text), category });
async function importCsv(project: string, name: string, rows: string) {
  const document = await upload(project, "invoice_export", name, HEAD + rows);
  commitImport(project, document.id, getCsvShape(project, document.id).mapping);
}
/** A reconciled real project: $10,000 accepted, $4,000 invoiced. */
async function build(currency = "USD") {
  const project = createProject({ customerName: "C", name: "P", currency, contractValue: "10000", periodStart: "2026-01-01", periodEnd: "2026-06-30" }).id;
  const sow = await upload(project, "contract", "sow.txt", `Statement of work\n${QUOTE}`);
  const mail = await upload(project, "acceptance", "mail.txt", `${ACCEPT}\n${LATER}`);
  const version = listVersions(project)[0]!.id;
  const obligation = saveObligation(project, version, terms({ currency }));
  setExecution(project, version, { status: "executed", effectiveDate: "2026-01-01", note: "Signed copy checked" });
  const evidence = saveEvidence(project, acceptance(mail.id));
  linkEvidence(project, obligation, "acceptance", evidence);
  await importCsv(project, "a.csv", `INV-1,2026-03-05,Milestone M1,4000,${currency},Paid\n`);
  const line = listInvoices(project)[0]!.lines[0]!.id;
  matchLine(project, line, [{ obligationId: obligation, amount: "" }]);
  setCoverage(project, COVER);
  runReconciliation(project);
  return { project, sow, mail, version, obligation, evidence, line, finding: listFindings(project)[0]!.id };
}
const finding = () => listFindings(id).find((f) => f.id === ids.finding)!;
const csv = async (project: string) => { const r = await exportCsv(new Request("http://localhost"), { params: Promise.resolve({ projectId: project }) }); return { status: r.status, body: await r.text(), name: r.headers.get("content-disposition") }; };

beforeEach(async () => {
  for (const p of listProjects()) await deleteProject(p.id);
  ids = await build();
  id = ids.project;
});

describe("freshness", () => {
  const changes: [string, () => unknown][] = [
    ["a document is added", () => upload(id, "delivery", "log.txt", "M1 completed on 20 February.")],
    ["a document is removed", () => deleteDocument(id, ids.mail.id)],
    ["invoices are imported", () => importCsv(id, "b.csv", "INV-2,2026-04-05,Milestone M1,1000,USD,Paid\n")],
    ["an invoice line is corrected", () => updateLine(id, ids.line, { description: "M1", amount: "4500", status: "paid", excluded: false })],
    ["an obligation is edited", () => saveObligation(id, ids.version, terms({ amount: "9000", quote: "" }), ids.obligation)],
    ["execution status changes", () => setExecution(id, ids.version, { status: "unknown", effectiveDate: "", note: "" })],
    ["evidence is edited", () => saveEvidence(id, acceptance(ids.mail.id, { decision: "conditional" }), ids.evidence)],
    ["evidence is reviewed", () => reviewEvidence(id, "acceptance", ids.evidence, "rejected")],
    ["a link is changed", () => setLinkStatus(id, listLinks(id)[0]!.id, "rejected")],
    ["an invoice match is changed", () => matchLine(id, ids.line, [], true)],
    ["coverage changes", () => setCoverage(id, { ...COVER, end: "2026-05-31" })],
  ];
  it.each(changes)("blocks decisions, exports and totals once %s", async (_, change) => {
    expect(reconciliationState(id).stale).toBe(false);
    expect((await csv(id)).status).toBe(200);
    expect(portfolioTotals(listProjects())[0]?.potentialMinor).toBe(600000);
    await change();
    expect(reconciliationState(id).stale).toBe(true);
    for (const f of listFindings(id)) for (const action of ["confirm", "dismiss", "defer"] as const) expect(() => reviewFinding(id, f.id, action, "note")).toThrow(/out of date/);
    const exported = await csv(id);
    expect(exported).toMatchObject({ status: 409, name: null });
    expect(exported.body).not.toContain("M1");
    expect(listProjects()[0]).toMatchObject({ stale: true });
    expect(portfolioTotals(listProjects())).toEqual([]);
  });
  it("cannot resolve a confirmed finding while stale, and can again after a rerun", () => {
    reviewFinding(id, ids.finding, "confirm", "");
    setCoverage(id, { ...COVER, note: "Checked again" });
    expect(() => reviewFinding(id, ids.finding, "resolve", "Invoiced")).toThrow(/out of date/);
    runReconciliation(id);
    expect(reviewFinding(id, ids.finding, "resolve", "Invoiced").reviewStatus).toBe("resolved");
  });
  it("refuses a decision made on an older version of the finding", () => {
    const seen = reviewToken(finding());
    updateLine(id, ids.line, { description: "M1", amount: "4500", status: "paid", excluded: false });
    runReconciliation(id);
    expect(() => reviewFinding(id, ids.finding, "confirm", "", seen)).toThrow(/changed after you opened it/);
    expect(reviewFinding(id, ids.finding, "confirm", "", reviewToken(finding())).reviewStatus).toBe("confirmed");
  });
  it("does not export a project that was never reconciled", async () => {
    const empty = createProject({ customerName: "C", name: "Empty", currency: "USD", contractValue: "1", periodStart: "2026-01-01", periodEnd: "2026-06-30" }).id;
    expect((await csv(empty)).status).toBe(409);
    expect((await csv("missing")).status).toBe(404);
  });
});

describe("demonstration data", () => {
  it("never reaches the business totals and is labelled in exports", async () => {
    const demo = await loadDemoProject();
    runReconciliation(demo);
    reviewFinding(demo, listFindings(demo).find((f) => f.type === "missing_milestone_invoice")!.id, "confirm", "");
    const euro = await build("EUR");
    expect(totalFindings(listFindings(demo)).identifiedMinor).toBe(23_000_00);
    expect(portfolioTotals(listProjects())).toEqual([
      { currency: "EUR", assessments: 1, potentialMinor: 600000, confirmedMinor: 0, resolvedMinor: 0 },
      { currency: "USD", assessments: 1, potentialMinor: 600000, confirmedMinor: 0, resolvedMinor: 0 },
    ]);
    expect(listProjects().filter(countsTowardsTotals).map((p) => p.id).sort()).toEqual([id, euro.project].sort());
    const [fromDemo, real] = [await csv(demo), await csv(id)];
    expect(fromDemo.name).toContain("quorent-demo-findings.csv");
    expect(fromDemo.body.trim().split("\r\n").slice(1).every((row) => row.endsWith("Synthetic demonstration data"))).toBe(true);
    expect(real.name).toContain("quorent-findings.csv");
    expect(real.body).toContain("Project records");
    setCoverage(id, { ...COVER, note: "x" });
    expect(portfolioTotals(listProjects()).map((t) => t.currency)).toEqual(["EUR"]);
  });
});

describe("review integrity", () => {
  const rerun = () => { runReconciliation(id); return finding(); };
  const lastNote = () => getFinding(id, ids.finding).reviews.find((r) => r.action === "reopened")?.note;
  beforeEach(() => { reviewFinding(id, ids.finding, "confirm", "Checked with finance"); });

  const material: [string, () => unknown, RegExp][] = [
    ["the quoted terms", () => saveObligation(id, ids.version, terms({ condition: "Acceptance by the steering group" }), ids.obligation), /terms changed/],
    ["the acceptance evidence", () => saveEvidence(id, acceptance(ids.mail.id, { quote: LATER, date: "2026-03-09" }), ids.evidence), /acceptance evidence changed/],
    ["further acceptance evidence", () => linkEvidence(id, ids.obligation, "acceptance", saveEvidence(id, acceptance(ids.mail.id, { title: "Again", quote: LATER }))), /acceptance evidence changed/],
    ["confirmed evidence to unreviewed", () => reviewEvidence(id, "acceptance", ids.evidence, "needs_review"), /no longer is/],
    ["the coverage period to a shorter one", () => setCoverage(id, { ...COVER, end: "2026-06-15" }), /coverage is narrower/],
  ];
  it.each(material)("reopens when the amount is the same but someone changes %s", (_, change, reason) => {
    change();
    expect(rerun()).toMatchObject({ reviewStatus: "needs_review", differenceMinor: 600000 });
    expect(lastNote()).toMatch(/^Reopened automatically\./);
    expect(lastNote()).toMatch(reason);
    // The earlier decision and its note stay on record.
    expect(getFinding(id, ids.finding).reviews.find((r) => r.action === "confirm")).toMatchObject({ note: "Checked with finance", toStatus: "confirmed" });
  });
  it("reopens when the same total is allocated from different invoice lines", async () => {
    updateLine(id, ids.line, { description: "Milestone M1", amount: "3000", status: "paid", excluded: false });
    await importCsv(id, "b.csv", "INV-2,2026-04-05,Milestone M1,1000,USD,Paid\n");
    matchLine(id, listInvoices(id)[1]!.lines[0]!.id, [{ obligationId: ids.obligation, amount: "" }]);
    expect(rerun()).toMatchObject({ reviewStatus: "needs_review", invoicedMinor: 400000, differenceMinor: 600000 });
    expect(lastNote()).toMatch(/allocation changed/);
  });

  const immaterial: [string, () => unknown][] = [
    ["nothing", () => undefined],
    ["labels and notes", () => { saveObligation(id, ids.version, terms({ ref: "M-1", description: "Build phase", clause: "4.1" }), ids.obligation); setCoverage(id, { ...COVER, note: "Spoke to finance" }); }],
    ["an unrelated document", () => upload(id, "other", "agenda.txt", "Agenda for the monthly meeting.")],
    ["unrelated invoices", async () => { await importCsv(id, "b.csv", "INV-9,2026-04-05,Hosting,12,USD,Paid\n"); matchLine(id, listInvoices(id)[1]!.lines[0]!.id, [], true); }],
    ["coverage to a longer period", () => setCoverage(id, { ...COVER, end: "2026-07-31" })],
    ["the same evidence, uploaded again", async () => {
      await deleteDocument(id, ids.mail.id);
      const again = await upload(id, "acceptance", "mail-copy.txt", `${ACCEPT}\n${LATER}`);
      linkEvidence(id, ids.obligation, "acceptance", saveEvidence(id, acceptance(again.id, { title: "Renamed" })));
    }],
  ];
  it.each(immaterial)("keeps the decision when someone changes %s", async (_, change) => {
    await change();
    runReconciliation(id);
    expect(rerun()).toMatchObject({ id: ids.finding, reviewStatus: "confirmed", isCurrent: true });
    expect(lastNote()).toBeUndefined();
  });
  it("reopens a resolved finding that goes away and comes back", () => {
    reviewFinding(id, ids.finding, "resolve", "Invoiced");
    updateLine(id, ids.line, { description: "M1", amount: "10000", status: "paid", excluded: false });
    expect(rerun()).toMatchObject({ reviewStatus: "resolved" });
    updateLine(id, ids.line, { description: "Milestone M1", amount: "4000", status: "paid", excluded: false });
    expect(rerun()).toMatchObject({ reviewStatus: "needs_review", isCurrent: true });
    expect(lastNote()).toMatch(/not detected by the previous reconciliation/);
  });
  it("treats decisions stored before the basis was recorded with care", () => {
    const forget = () => getDb().update(findings).set({ basis: null }).where(eq(findings.id, ids.finding)).run();
    forget();
    expect(rerun().reviewStatus).toBe("confirmed");
    forget();
    setCoverage(id, { ...COVER, note: "Changed" });
    expect(rerun().reviewStatus).toBe("needs_review");
    expect(lastNote()).toMatch(/original basis was not recorded/);
  });
  it("keeps document text out of the stored basis", () => {
    expect(JSON.stringify(finding().basis)).not.toContain("accept Milestone");
    expect(finding().basis?.items.length).toBe(3);
  });
});

describe("readiness", () => {
  const open = () => checksBeforeReconciling(readiness(id)).filter((c) => !c.done).map((c) => c.label);
  it("never words an open step as finished", () => {
    const empty = createProject({ customerName: "C", name: "Empty", currency: "USD", contractValue: "1", periodStart: "2026-01-01", periodEnd: "2026-06-30" }).id;
    expect(checksBeforeReconciling(readiness(empty)).map((c) => c.label)).toEqual(["No contract uploaded", "No obligations recorded", "No delivery or acceptance evidence", "No invoices imported", "Invoice coverage not confirmed"]);
  });
  it("lists only what is unfinished", () => {
    expect(open()).toEqual([]);
    reviewEvidence(id, "acceptance", ids.evidence, "needs_review");
    setCoverage(id, { ...COVER, status: "partial" });
    expect(open()).toEqual(["1 evidence record or link to review", "Invoice export is known to be incomplete"]);
  });
  it("points out a signed amendment without terms and a line that is only partly allocated", async () => {
    const change = await upload(id, "amendment", "co.txt", "Change order CO-1 reduces the fee.");
    setExecution(id, listVersions(id).find((v) => v.documentId === change.id)!.id, { status: "executed", effectiveDate: "2026-02-01", note: "Signed" });
    matchLine(id, ids.line, [{ obligationId: ids.obligation, amount: "1500" }]);
    expect(open()).toEqual(["1 executed amendment has no recorded terms", "1 invoice line to match"]);
  });
  it("counts one project only", async () => {
    await build();
    expect(readiness(id).documents.total).toBe(3);
    expect(readiness(id).obligations.total).toBe(listObligations(id).length);
    expect(readiness(id).evidence.total).toBe(listAcceptance(id).length);
  });
});

it("stores one run per reconciliation with the version of the records it used", () => {
  runReconciliation(id);
  const runs = getDb().select().from(analysisRuns).where(eq(analysisRuns.projectId, id)).all();
  expect(runs).toHaveLength(2);
  expect(new Set(runs.map((r) => r.inputsVersion))).toEqual(new Set([getDb().select().from(projects).where(eq(projects.id, id)).get()!.inputsVersion]));
});
