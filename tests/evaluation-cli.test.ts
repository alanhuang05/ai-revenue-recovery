import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/** Runs the real command against a local stand-in for the API. Nothing leaves this computer. */
const KEY = "sk-stand-in-secret";
let status = 200;
const seen: string[] = [];
const server = http.createServer((request, response) => {
  let body = "";
  request.on("data", (part) => { body += part; }).on("end", () => {
    seen.push(`${request.method} ${request.url?.split("?")[0]}`);
    if (status !== 200) return response.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify({ type: "error", error: { type: "x", message: `bad ${KEY}` } }));
    if (request.method === "GET") return response.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ id: "claude-opus-5-6", type: "model", display_name: "M", created_at: "2026-01-01T00:00:00Z" }));
    const text = body.includes('"obligations"') ? '{"title":"T","effective_date":null,"execution_observation":null,"obligations":[]}' : body.includes('"delivery"') ? '{"delivery":[],"acceptance":[]}' : '{"links":[]}';
    const events = [
      { type: "message_start", message: { id: "m", type: "message", role: "assistant", model: "claude-opus-5-6", content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1000, output_tokens: 1 } } },
      { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } }, { type: "content_block_delta", index: 0, delta: { type: "text_delta", text } }, { type: "content_block_stop", index: 0 },
      { type: "message_delta", delta: { stop_reason: "end_turn", stop_sequence: null }, usage: { output_tokens: 100 } }, { type: "message_stop" },
    ];
    response.writeHead(200, { "content-type": "text/event-stream" }).end(events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join(""));
  });
});
beforeAll(() => new Promise<void>((resolve) => { server.listen(0, "127.0.0.1", resolve); }));
afterAll(() => new Promise<void>((resolve) => { server.close(() => resolve()); }));

function run(args: string[], env: Record<string, string> = {}) {
  return new Promise<{ code: number | null; output: string }>((resolve) => {
    const child = spawn(process.execPath, ["--conditions=react-server", "--import", "tsx", "evaluation/run.ts", ...args], {
      env: { ...process.env, LLM_PROVIDER: "anthropic", ANTHROPIC_API_KEY: KEY, ANTHROPIC_MODEL: "claude-opus-5-6", ANTHROPIC_BASE_URL: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, ...env },
    });
    let output = "";
    child.stdout.on("data", (d) => { output += d; });
    child.stderr.on("data", (d) => { output += d; });
    child.on("close", (code) => resolve({ code, output }));
  });
}

describe("evaluation command", () => {
  it("stops with instructions when nothing is configured", async () => {
    const { code, output } = await run(["live"], { LLM_PROVIDER: "", ANTHROPIC_API_KEY: "", ANTHROPIC_MODEL: "" });
    expect(code).toBe(2);
    expect(output).toMatch(/No model provider is configured[\s\S]*ANTHROPIC_MODEL=/);
  }, 30_000);
  it("checks access without sending a document", async () => {
    seen.length = 0;
    const { code, output } = await run(["check"]);
    expect({ code, seen }).toEqual({ code: 0, seen: ["GET /v1/models/claude-opus-5-6"] });
    expect(output).toContain("extraction itself has not been tested");
  }, 30_000);
  it.each([[401, /API key was rejected/], [404, /model was not found/]])("sends nothing and hides the key after HTTP %i", async (code, message) => {
    status = code;
    seen.length = 0;
    const result = await run(["live", "scenario=tamsin"]);
    status = 200;
    expect(result.code).toBe(2);
    expect(result.output).toMatch(message);
    expect(result.output).not.toContain(KEY);
    expect(seen.every((r) => r.startsWith("GET"))).toBe(true);
  }, 30_000);
  it("reports misses, tokens and estimated cost from a live run", async () => {
    const { code, output } = await run(["live", "scenario=tamsin"]);
    const file = /Report: (.+)\.md/.exec(output)![1]!;
    const [json, markdown] = [fs.readFileSync(`${file}.json`, "utf8"), fs.readFileSync(`${file}.md`, "utf8")];
    fs.rmSync(`${file}.json`); fs.rmSync(`${file}.md`);
    // Four documents and no records to match. Everything was missed, nothing was invented, and review still reaches the right answer.
    expect(JSON.parse(json)).toMatchObject({ mode: "live", cost: { nanoDollars: 4 * (1000 * 4000 + 100 * 20000) }, results: [{ usage: { inputTokens: 4000, outputTokens: 400 }, score: { obligationRecall: { correct: 0, total: 3 } }, fullReview: { asExpected: true } }] });
    expect(code).toBe(1);
    expect(output).toContain("tamsin: missing obligation, T1");
    expect(markdown).toContain("Estimated cost: $0.0240");
    expect(json + markdown + output).not.toContain(KEY);
  }, 30_000);
});
