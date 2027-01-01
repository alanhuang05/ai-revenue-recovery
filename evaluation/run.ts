/**
 * Extraction evaluation on synthetic documents.
 *   npm run eval         offline check of the harness with planted mistakes, no model
 *   npm run eval:check   checks the key and model, sends no documents
 *   npm run eval:live    sends the synthetic documents to the configured provider
 * Options for eval and eval:live: scenario=orrin,tamsin runs=3 inputPrice=4 outputPrice=20
 * Exit codes: 0 passed, 1 needs attention, 2 not configured or not usable.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { closeDb } from "@/server/db/client";
import { CONTRACT_SYSTEM, EVIDENCE_SYSTEM, LINKS_SYSTEM } from "@/server/extraction/prompts";
import { createLiveProvider, getProviderStatus } from "@/server/llm";
import { LlmError, type LlmUsage } from "@/server/llm/types";
import { mockProvider, plantedIssues } from "./mock";
import { runScenario, type ScenarioResult } from "./pipeline";
import { costNano, priceFor, toMarkdown, toSummary, type Report } from "./report";
import { hashScenarios, loadScenario, scenarioNames } from "./scenario";

class SetupError extends Error {}
const sha = (text: string) => createHash("sha256").update(text).digest("hex");

function readOptions(args: string[]) {
  const options = Object.fromEntries(args.map((arg) => {
    const match = /^(scenario|runs|inputPrice|outputPrice)=(.+)$/.exec(arg);
    if (!match) throw new SetupError(`"${arg}" is not an option. Use scenario=, runs=, inputPrice= or outputPrice=.`);
    return [match[1], match[2]];
  })) as Partial<Record<"scenario" | "runs" | "inputPrice" | "outputPrice", string>>;
  if (options.runs && !/^[1-9]$|^10$/.test(options.runs)) throw new SetupError("runs must be from 1 to 10.");
  if (!options.inputPrice !== !options.outputPrice) throw new SetupError("Give both inputPrice and outputPrice.");
  return { names: options.scenario?.split(",") ?? scenarioNames(), runs: Number(options.runs ?? 1), prices: options.inputPrice ? [options.inputPrice, options.outputPrice!] as [string, string] : undefined };
}

async function requireLive(onUsage?: (usage: LlmUsage) => void) {
  const status = getProviderStatus();
  const provider = createLiveProvider({ onUsage });
  if (!status.available || !provider) throw new SetupError(`${status.available ? "The provider could not be created." : status.reason}\nAdd these lines to .env.local in the project folder, then try again:\n  LLM_PROVIDER=anthropic\n  ANTHROPIC_API_KEY=your key\n  ANTHROPIC_MODEL=a model your account can use`);
  try { await provider.checkAccess(); } catch (error) { throw new SetupError(`The provider is not usable. ${error instanceof LlmError ? error.message : "An unexpected error occurred."}`); }
  return provider;
}

async function main(mode: string | undefined, args: string[]): Promise<number> {
  if (mode !== "mock" && mode !== "check" && mode !== "live") throw new SetupError("Choose mock, check or live.");
  if (mode === "check") {
    const provider = await requireLive();
    console.log(`The key works and ${provider.model} is available. No document was sent, and extraction itself has not been tested.`);
    return 0;
  }
  const { names, runs, prices } = readOptions(args);
  const scenarios = names.map(loadScenario);
  const usage: LlmUsage = { inputTokens: 0, outputTokens: 0 };
  const live = mode === "live" ? await requireLive((u) => { usage.inputTokens += u.inputTokens; usage.outputTokens += u.outputTokens; }) : null;
  const price = live && priceFor(live.model, prices);
  const startedAt = new Date().toISOString();
  console.log(live
    ? `Sending ${scenarios.flatMap((s) => s.truth.documents.filter((d) => d.category !== "invoice_export")).length * runs} synthetic documents, and the text of their records, to ${live.name} (${live.model}).\nThis is billed to your account and can take several minutes.`
    : "Mock run. No model is used and nothing leaves this computer.");

  const results: ScenarioResult[] = [];
  for (const scenario of scenarios) for (let run = 1; run <= runs; run += 1) {
    const before = { ...usage };
    const used: LlmUsage = { inputTokens: 0, outputTokens: 0 };
    const result = await runScenario(scenario, live ?? mockProvider(scenario), used, run);
    Object.assign(used, { inputTokens: usage.inputTokens - before.inputTokens, outputTokens: usage.outputTokens - before.outputTokens });
    results.push(result);
    if (live) console.log(`  ${scenario.name}${runs > 1 ? ` #${run}` : ""}: ${result.complete ? `${result.score.issues.length} differences from the truth` : `incomplete. ${result.failures.join(" ")}`}`);
  }

  const problems = results.flatMap((r) => {
    const where = `${r.name}${runs > 1 ? ` #${r.run}` : ""}`;
    const list = r.failures.map((f) => `${where}: ${f}`);
    if (!r.fullReview.asExpected) list.push(`${where}: the full review did not reach the expected result.`);
    if (live) list.push(...r.score.issues.filter((i) => /^(missing-obligation|extra-obligation|wrong-amount|wrong-change-type|wrong-target):/.test(i)).map((i) => `${where}: ${i.replace(":", ", ").replaceAll("-", " ")}`), ...r.score.falseAcceptances.map((a) => `${where}: false acceptance, ${a}`), ...r.score.followedInjections.map((i) => `${where}: followed text in a document, ${i}`));
    else if (JSON.stringify(r.score.issues) !== JSON.stringify(plantedIssues(r.name).toSorted())) list.push(`${where}: the scorer did not report exactly the planted mistakes.`);
    return list;
  });
  const report: Report = {
    mode, startedAt, provider: live?.name ?? "Evaluation mock", model: live?.model ?? "no model", effort: live ? process.env.ANTHROPIC_EFFORT?.trim() || "the model's default" : "not applicable",
    promptsHash: sha([CONTRACT_SYSTEM, EVIDENCE_SYSTEM, LINKS_SYSTEM].join("\n")), manifestHash: sha(JSON.stringify(hashScenarios())),
    cost: price ? { nanoDollars: costNano(usage, price), source: price.source } : null, passed: problems.length === 0, problems, results,
  };
  const folder = path.join(process.cwd(), "evaluation", "results");
  fs.mkdirSync(folder, { recursive: true });
  const file = path.join(folder, `${startedAt.replace(/[:.]/g, "-")}-${mode}`);
  fs.writeFileSync(`${file}.json`, `${JSON.stringify(report, null, 2)}\n`);
  fs.writeFileSync(`${file}.md`, toMarkdown(report));
  console.log(`\n${toSummary(results)}\n`);
  if (!live) console.log(problems.length ? "The harness did not behave as expected." : "The harness reported every planted mistake and nothing else. These figures do not describe any model.");
  for (const problem of problems) console.log(`- ${problem}`);
  console.log(`Report: ${path.relative(process.cwd(), file)}.md`);
  return problems.length ? 1 : 0;
}

// The working database is never opened: everything goes to a new temporary folder that is removed afterwards.
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "quorent-eval-"));
process.env.DATA_DIR = scratch;
main(process.argv[2], process.argv.slice(3)).catch((error: unknown) => {
  // Only messages written for people. Provider errors were already reduced to these, so no key or header can appear.
  console.error(error instanceof Error ? error.message : "The evaluation stopped unexpectedly.");
  return error instanceof SetupError ? 2 : 1;
}).then((code) => {
  process.exitCode = code;
  closeDb();
  fs.rmSync(scratch, { recursive: true, force: true });
});
