/** Turns results into the JSON and Markdown reports. Estimates cost with integers only. */
import { formatMoney, sumMinor } from "@/lib/money";
import type { Finding, ScenarioResult } from "./pipeline";
import type { Ratio, Score } from "./score";

/** List prices in US dollars per million tokens, as published on PRICES_AS_OF for the provider's own API. Equal to micro-dollars per token. */
export const PRICES_AS_OF = "2026-12-10";
const PRICES: Record<string, [input: string, output: string]> = {
  "claude-opus-5-6": ["4", "20"], "claude-opus-5-5": ["4", "20"], "claude-sonnet-5-6": ["2", "10"], "claude-sonnet-5-5": ["2", "10"],
  "claude-haiku-5-5": ["0.10", "0.50"], "claude-haiku-4-5": ["1", "5"],
};
/** "0.10" dollars per million tokens is 100 nano-dollars per token. */
function nanoPerToken(price: string): number {
  const match = /^(\d{1,4})(?:\.(\d{1,3}))?$/.exec(price);
  if (!match) throw new Error(`"${price}" is not a price. Use dollars per million tokens, such as 4 or 0.50.`);
  return Number(match[1]! + (match[2] ?? "").padEnd(3, "0"));
}
export function priceFor(model: string, override?: [string, string]): { input: number; output: number; source: string } | null {
  const price = override ?? PRICES[model];
  return price ? { input: nanoPerToken(price[0]), output: nanoPerToken(price[1]), source: override ? "the prices given on the command line" : `list prices of ${PRICES_AS_OF}` } : null;
}
export function costNano(usage: { inputTokens: number; outputTokens: number }, price: { input: number; output: number }): number {
  return sumMinor([usage.inputTokens * price.input, usage.outputTokens * price.output]);
}
export const formatNano = (nano: number) => `$${Math.floor(nano / 1e9)}.${String(Math.round((nano % 1e9) / 1e5)).padStart(4, "0")}`;

export type Report = {
  mode: "mock" | "live"; startedAt: string; provider: string; model: string; effort: string; promptsHash: string; manifestHash: string;
  cost: { nanoDollars: number; source: string } | null; passed: boolean; problems: string[]; results: ScenarioResult[];
};

const METRICS: [keyof Score, string][] = [
  ["obligationPrecision", "Obligation precision"], ["obligationRecall", "Obligation recall"], ["amounts", "Amounts"], ["triggers", "Billing triggers"],
  ["changeTypes", "Amendment type"], ["changeTargets", "Amendment target"], ["acceptancePrecision", "Acceptance precision"], ["acceptanceRecall", "Acceptance recall"], ["decisions", "Acceptance decision"],
  ["deliveryPrecision", "Delivery precision"], ["deliveryRecall", "Delivery recall"], ["deliveryStatuses", "Delivery status"], ["scopeFlags", "Out-of-scope flag"],
  ["linkPrecision", "Evidence match precision"], ["linkRecall", "Evidence match recall"], ["splits", "Split invoice lines"], ["quotes", "Quotation found in source"],
];
const shown = ({ correct, total }: Ratio) => (total ? `${correct}/${total}` : "none");
const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;
const median = (values: number[]) => values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;
const label = (r: ScenarioResult, runs: number) => r.name + (runs > 1 ? ` #${r.run}` : "");

export function toMarkdown(report: Report): string {
  const { results } = report;
  const runs = Math.max(...results.map((r) => r.run));
  const row = (...cells: string[]) => `| ${cells.map((c) => c.replaceAll("|", "\\|")).join(" | ")} |`;
  const table = (head: string[], rows: string[][]) => [row(...head), row(...head.map(() => "---")), ...rows.map((r) => row(...r))].join("\n");
  const money = (r: ScenarioResult, minor: number) => formatMoney(minor, r.currency);
  const sum = (key: keyof Score): Ratio => results.reduce((a, r) => ({ correct: a.correct + (r.score[key] as Ratio).correct, total: a.total + (r.score[key] as Ratio).total }), { correct: 0, total: 0 });
  const names = results.map((r) => label(r, runs));
  const finding = (r: ScenarioResult, f: Finding) => `${f.obligation ?? "Scope"}: ${f.type.replaceAll("_", " ")}${f.amountMinor === null ? "" : ` ${money(r, f.amountMinor)}`}`;
  return [
    `# Extraction evaluation, ${report.mode === "mock" ? "mock run" : "live run"}`,
    report.mode === "mock"
      ? "**This run did not use a model.** The answers are made from the truth with known mistakes planted in them, to check that the harness measures correctly. None of these figures describe extraction accuracy."
      : `Synthetic documents only. These figures describe ${results.length} runs on small, invented engagements. They do not predict accuracy on real contracts.`,
    table(["", ""], [
      ["Started", report.startedAt], ["Provider and model", `${report.provider}, ${report.model}`], ["Effort", report.effort],
      ["Result", report.passed ? (report.mode === "mock" ? "The harness works" : "No serious mistake found") : "Needs attention"], ["Prompts", report.promptsHash.slice(0, 12)], ["Scenarios", report.manifestHash.slice(0, 12)],
    ]),
    ...(report.problems.length ? ["## Needs attention", report.problems.map((p) => `- ${p}`).join("\n")] : []),
    "## Extraction, before any review", "Correct out of total. Precision counts records that should not be there. Recall counts records that were missed.",
    table(["Measure", ...names, "All"], [
      ...METRICS.map(([key, text]) => [text, ...results.map((r) => shown(r.score[key] as Ratio)), shown(sum(key))]),
      ["False acceptances", ...results.map((r) => String(r.score.falseAcceptances.length)), String(results.flatMap((r) => r.score.falseAcceptances).length)],
      ["Embedded instructions followed", ...results.map((r) => String(r.score.followedInjections.length)), String(results.flatMap((r) => r.score.followedInjections).length)],
    ]),
    "## Missed billing, after review",
    "A simulated reviewer works from the truth. With decisions only, the reviewer confirms correct records and rejects wrong ones. With a full review, the reviewer also corrects and adds records. The full review must always reach the expected result, because the calculation does not depend on the model.",
    table(["Scenario", "Expected", "Decisions only", "Wrongly claimed", "Full review", "Corrections", "Additions"], results.map((r) => [
      label(r, runs), money(r, r.expected.missedMinor), `${money(r, r.decisionsOnly.correctMinor)} found${r.decisionsOnly.asExpected ? ", all findings as expected" : ""}`, money(r, r.decisionsOnly.wrongMinor),
      `${money(r, r.fullReview.missedMinor)}${r.fullReview.asExpected ? "" : " (not as expected)"}`, String(r.fullReview.corrections), String(r.fullReview.additions),
    ])),
    "## Time and tokens",
    table(["Scenario", "Calls", "Failed or refused", "Median call", "Slowest call", "Total", "Input tokens", "Output tokens"], results.map((r) => {
      const times = r.calls.map((c) => c.ms);
      return [label(r, runs), String(r.calls.length), String(r.calls.filter((c) => !c.ok).length), seconds(median(times)), seconds(Math.max(0, ...times)), seconds(sumMinor(times)), String(r.usage.inputTokens), String(r.usage.outputTokens)];
    })),
    report.mode === "mock" ? "No tokens were used." : report.cost ? `Estimated cost: ${formatNano(report.cost.nanoDollars)}, from ${report.cost.source}. Output tokens include the model's thinking. Check the provider's console for what was billed.` : "Cost was not estimated, because no price is recorded for this model. Give one with inputPrice= and outputPrice=.",
    "## Details by scenario",
    ...results.flatMap((r) => [
      `### ${label(r, runs)}: ${r.title}`,
      [...r.failures.map((f) => `- Failed: ${f}`), ...r.score.issues.map((i) => `- ${i}`)].join("\n") || "- No differences from the truth.",
      `Expected findings: ${r.expected.findings.map((f) => finding(r, f)).join("; ") || "none"}.`,
      `Findings after a full review: ${r.fullReview.findings.map((f) => finding(r, f)).join("; ") || "none"}.`,
    ]),
  ].join("\n\n") + "\n";
}

/** Short table for the terminal. */
export function toSummary(results: ScenarioResult[]): string {
  const runs = Math.max(...results.map((r) => r.run));
  const rows = [["Scenario", "Obligations", "Amounts", "Decisions", "False accept.", "Matches", "Quotes", "Missed billing after full review"], ...results.map((r) => [
    label(r, runs), shown(r.score.obligationRecall), shown(r.score.amounts), shown(r.score.decisions), String(r.score.falseAcceptances.length), shown(r.score.linkRecall), shown(r.score.quotes),
    `${formatMoney(r.fullReview.missedMinor, r.currency)}, expected ${formatMoney(r.expected.missedMinor, r.currency)}`,
  ])];
  const widths = rows[0]!.map((_, i) => Math.max(...rows.map((r) => r[i]!.length)));
  return rows.map((r) => r.map((cell, i) => cell.padEnd(widths[i]!)).join("  ").trimEnd()).join("\n");
}
