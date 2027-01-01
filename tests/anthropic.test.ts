import Anthropic from "@anthropic-ai/sdk";
import { afterEach, describe, expect, it } from "vitest";
import { contractSchema, evidenceSchema, linksSchema } from "@/server/extraction/schemas";
import { createLiveProvider, getProviderStatus } from "@/server/llm";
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
    await expect(providerWith(() => stream('{"links":[{"obl', reason)).generate(request)).rejects.toThrow(message);
  });
  it("marks malformed JSON as retryable", async () => {
    await expect(providerWith(() => stream('{"links":')).generate(request)).rejects.toMatchObject({ retryable: true });
  });
  it.each([[401, /API key was rejected/], [404, /model was not found/], [429, /rate limit/], [500, /returned an error \(500\)/]])("explains HTTP %i", async (status, message) => {
    const respond = () => new Response(JSON.stringify({ type: "error", error: { type: "x", message: "secret detail" } }), { status, headers: { "content-type": "application/json" } });
    await expect(providerWith(respond).generate(request)).rejects.toThrow(message);
  });
  it.each([[400, /structured outputs/], [403, /API key|access|permission/i], [529, /overloaded/]])("explains HTTP %i without repeating the provider's message", async (status, message) => {
    const respond = () => new Response(JSON.stringify({ type: "error", error: { type: "x", message: "secret detail" } }), { status, headers: { "content-type": "application/json" } });
    const error = await providerWith(respond).generate(request).catch((e: Error) => e);
    expect(String(error)).toMatch(message);
    expect(String(error)).not.toContain("secret detail");
  });
  it("gives up on a response that starts and then stalls", async () => {
    const stalled = () => new Response(new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode("event: ping\ndata: {\"type\":\"ping\"}\n\n")); } }), { headers: { "content-type": "text/event-stream" } });
    const client = new Anthropic({ apiKey: "test", maxRetries: 0, fetch: async (_url, init) => {
      const response = stalled();
      const reader = response.body!.getReader();
      return new Response(new ReadableStream({
        async pull(c) { const { value } = await reader.read(); if (value) c.enqueue(value); },
        start(c) { init?.signal?.addEventListener("abort", () => c.error(new DOMException("Aborted", "AbortError"))); },
      }), { headers: response.headers });
    } });
    const provider = new AnthropicProvider({ apiKey: "test", model: "m", client, timeoutMs: 1000 });
    await expect(provider.generate(request)).rejects.toThrow(/did not finish within 1 seconds/);
  });
  it("reports tokens even when the answer is refused", async () => {
    const used: object[] = [];
    const client = new Anthropic({ apiKey: "test", maxRetries: 0, fetch: async () => stream("", "refusal") });
    await expect(new AnthropicProvider({ apiKey: "test", model: "m", client, onUsage: (u) => used.push(u) }).generate(request)).rejects.toThrow(/declined/);
    expect(used).toEqual([{ inputTokens: 1, outputTokens: 1 }]);
  });
  it("checks access without sending content", async () => {
    const calls: string[] = [];
    const client = new Anthropic({ apiKey: "test", maxRetries: 0, fetch: async (url, init) => {
      calls.push(`${init?.method} ${new URL(String(url)).pathname} ${init?.body ?? ""}`.trim());
      return Response.json({ id: "m", type: "model", display_name: "M", created_at: "2026-01-01T00:00:00Z" });
    } });
    await new AnthropicProvider({ apiKey: "test", model: "some-model", client }).checkAccess();
    expect(calls.map((c) => c.toUpperCase())).toEqual(["GET /V1/MODELS/SOME-MODEL"]);
  });
});

describe("provider configuration", () => {
  const set = (values: Record<string, string>) => Object.assign(process.env, { LLM_PROVIDER: "anthropic", ANTHROPIC_API_KEY: "sk-secret", ANTHROPIC_MODEL: "some-model", ...values });
  afterEach(() => { for (const key of ["LLM_PROVIDER", "ANTHROPIC_API_KEY", "ANTHROPIC_MODEL", "ANTHROPIC_EFFORT", "ANTHROPIC_TIMEOUT_SECONDS"]) delete process.env[key]; });

  it("is unavailable until fully configured", () => {
    expect(getProviderStatus()).toEqual({ available: false, reason: "No model provider is configured." });
    expect(createLiveProvider()).toBeNull();
    set({ ANTHROPIC_API_KEY: " ", ANTHROPIC_TIMEOUT_SECONDS: "30" });
    expect(getProviderStatus()).toMatchObject({ available: false });
    set({});
    expect(getProviderStatus()).toEqual({ available: true, name: "Anthropic", model: "some-model" });
  });
  it.each([["LLM_PROVIDER", "openai", /not supported/], ["ANTHROPIC_EFFORT", "extreme", /ANTHROPIC_EFFORT must be/], ["ANTHROPIC_TIMEOUT_SECONDS", "5", /from 10 to 3600/], ["ANTHROPIC_MODEL", "", /ANTHROPIC_MODEL is not set/]])(
    "explains a wrong %s and never falls back", (key, value, reason) => {
      set({ [key]: value });
      const status = getProviderStatus();
      expect(status.available).toBe(false);
      expect(JSON.stringify(status)).toMatch(reason);
      expect(JSON.stringify(status)).not.toContain("sk-secret");
      expect(createLiveProvider()).toBeNull();
    });
});
