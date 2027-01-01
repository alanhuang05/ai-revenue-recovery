import fs from "node:fs";
import { describe, expect, it } from "vitest";
import type { LlmProvider } from "@/server/llm/types";
import { listProjects } from "@/server/services/projects";
import { mockProvider, plantedIssues } from "../evaluation/mock";
import { runScenario } from "../evaluation/pipeline";
import { costNano, formatNano, priceFor, toMarkdown } from "../evaluation/report";
import { hashScenarios, loadScenario, MANIFEST, scenarioNames } from "../evaluation/scenario";
import { overlap } from "../evaluation/score";

const answering = (name: string, answer: LlmProvider["generate"]): LlmProvider => ({ name, model: "none", external: false, generate: answer });
const nothing = answering("Empty", async (r) => (r.task === "contract" ? { title: "x", effective_date: null, execution_observation: null, obligations: [] } : r.task === "evidence" ? { delivery: [], acceptance: [] } : { links: [] }));

describe("evaluation scenarios", () => {
  it("has the five scenarios, unchanged since their hashes were recorded", () => {
    expect(scenarioNames()).toEqual(["acme", "brightwater", "halden", "orrin", "tamsin"]);
    expect(JSON.parse(fs.readFileSync(MANIFEST, "utf8"))).toEqual(hashScenarios());
    expect(() => loadScenario("../../demo")).toThrow(/no scenario/);
  });

  describe.each(scenarioNames())("%s", (name) => {
    it("reaches the expected findings from the truth alone", async () => {
      // With nothing extracted, every record comes from the truth file, so this tests the truth against the engine.
      const result = await runScenario(loadScenario(name), nothing);
      expect(result.fullReview).toMatchObject({ asExpected: true, wrongMinor: 0, corrections: 0 });
      expect(result.decisionsOnly.missedMinor).toBe(0);
      expect(result.score.obligationRecall.correct).toBe(0);
    });
    it("scores perfect answers as perfect", async () => {
      const result = await runScenario(loadScenario(name), mockProvider(loadScenario(name), { plant: false }));
      expect(result).toMatchObject({ complete: true, decisionsOnly: { asExpected: true }, fullReview: { asExpected: true, corrections: 0, additions: 0 } });
      expect(result.score.issues).toEqual([]);
    });
    it("reports exactly the planted mistakes, and a full review still recovers", async () => {
      const result = await runScenario(loadScenario(name), mockProvider(loadScenario(name)));
      expect(result.score.issues).toEqual(plantedIssues(name).toSorted());
      expect(result.fullReview).toMatchObject({ asExpected: true, wrongMinor: 0 });
    });
  });

  it("counts a failed document as failed and its records as missed", async () => {
    const scenario = loadScenario("orrin");
    const good = mockProvider(scenario, { plant: false });
    const result = await runScenario(scenario, answering("Half", async (r) => (r.task === "evidence" ? "not what was asked for" : good.generate(r))));
    expect(result.complete).toBe(false);
    expect(result.failures).toHaveLength(2);
    expect(result.calls.filter((c) => c.task === "evidence")).toHaveLength(4);
    expect(result.score.acceptanceRecall).toEqual({ correct: 0, total: 2 });
  });
  it("refuses to run against a working data folder", async () => {
    const before = process.env.DATA_DIR;
    process.env.DATA_DIR = "./data";
    try { await expect(runScenario(loadScenario("orrin"), nothing)).rejects.toThrow(/temporary data folder/); } finally { process.env.DATA_DIR = before; }
    expect(listProjects().length).toBeGreaterThan(0);
  });
});

describe("scoring", () => {
  const text = "We accept Milestone M1 as complete. The prototype tested well. We accept Milestone M2.";
  it("compares quotations by the passage they cover", () => {
    expect(overlap(text, "We accept Milestone M1 as complete.", "We accept Milestone M1 as complete. The prototype tested well.")).toBe(1);
    expect(overlap(text, "We accept Milestone M1 as complete.", "We accept Milestone M2.")).toBe(0);
    expect(overlap(text, "We accept Milestone M1 as complete.", "")).toBe(0);
  });
  it("adds up cost in whole nano-dollars and never guesses a price", () => {
    const price = priceFor("claude-opus-5-6")!;
    expect(formatNano(costNano({ inputTokens: 100_000, outputTokens: 10_000 }, price))).toBe("$0.6000");
    expect(formatNano(costNano({ inputTokens: 1_000_000, outputTokens: 0 }, priceFor("x", ["0.10", "0.50"])!))).toBe("$0.1000");
    expect(priceFor("some-other-model")).toBeNull();
    expect(() => priceFor("x", ["free", "1"])).toThrow(/not a price/);
  });
  it("says plainly that a mock run measures no model", async () => {
    const results = [await runScenario(loadScenario("tamsin"), mockProvider(loadScenario("tamsin")))];
    const report = toMarkdown({ mode: "mock", startedAt: "", provider: "", model: "", effort: "", promptsHash: "", manifestHash: "", cost: null, passed: true, problems: [], results });
    expect(report).toContain("This run did not use a model.");
    expect(report).toContain("No tokens were used.");
  });
});
