import Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it } from "vitest";
import { contractSchema, evidenceSchema, linksSchema } from "@/server/extraction/schemas";
import { getProviderStatus } from "@/server/llm";
import { AnthropicProvider } from "@/server/llm/anthropic";

/** Runs the real SDK against a local stand-in for the API. No network calls are made. */
function providerWith(respond: (body: Record<string, unknown>) => Response) {
  const client = new Anthropic({ apiKey: "test", maxRetries: 0, fetch: async (_url, init) => respond(JSON.parse(String(init?.body))) });
  return new AnthropicProvider({ apiKey: "test", model: "configured-model", client });
}
function stream(text: string, stopReason = "end_turn"): Response {
  const events = [
    { type: "message_start", message: { id: "m", type: "message", role: "assistant", model: "configured-model", content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } },
    { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
    { type: "content_block_delta", index: 0, delta: { type: "text_delta", text } },
    { type: "content_block_stop", index: 0 },
    { type: "message_delta", delta: { stop_reason: stopReason, stop_sequence: null }, usage: { output_tokens: 1 } },
    { type: "message_stop" },
  ];
  return new Response(events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join(""), { headers: { "content-type": "text/event-stream" } });
}
const request = { task: "links" as const, system: "s", prompt: "p", schema: linksSchema };

describe("Anthropic provider", () => {
  it("sends the configured model and a JSON schema, and returns parsed JSON", async () => {
    let body: Record<string, unknown> = {};
    const result = await providerWith((b) => { body = b; return stream('{"links":[]}'); }).generate(request);
    expect(result).toEqual({ links: [] });
    expect(body).toMatchObject({ model: "configured-model", output_config: { format: { type: "json_schema", schema: { type: "object", additionalProperties: false } } } });
  });
  it("can express every extraction schema", async () => {
    const samples = [
      [contractSchema, { title: "T", effective_date: null, execution_observation: null, obligations: [] }],
      [evidenceSchema, { delivery: [], acceptance: [] }],
      [linksSchema, { links: [] }],
    ] as const;
    for (const [schema, sample] of samples) {
      await expect(providerWith(() => stream(JSON.stringify(sample))).generate({ ...request, schema })).resolves.toEqual(sample);
    }
  });
  it.each([["refusal", /declined/], ["max_tokens", /cut off/], ["schema_enforcement_failed", /complete response/]])("explains a %s stop", async (reason, message) => {
    await expect(providerWith(() => stream('{"links":[]}', reason)).generate(request)).rejects.toThrow(message);
  });
  it("marks malformed JSON as retryable", async () => {
    await expect(providerWith(() => stream('{"links":')).generate(request)).rejects.toMatchObject({ retryable: true });
  });
  it.each([[401, /API key was rejected/], [404, /model was not found/], [429, /rate limit/], [500, /returned an error \(500\)/]])("explains HTTP %i", async (status, message) => {
    const respond = () => new Response(JSON.stringify({ type: "error", error: { type: "x", message: "secret detail" } }), { status, headers: { "content-type": "application/json" } });
    await expect(providerWith(respond).generate(request)).rejects.toThrow(message);
  });
  it("is unavailable until fully configured", () => {
    expect(getProviderStatus()).toEqual({ available: false, reason: "No model provider is configured." });
  });
});
