import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { LlmError, type LlmProvider, type LlmRequest, type LlmUsage } from "./types";

export const EFFORTS = ["low", "medium", "high", "xhigh", "max"] as const;
export type Effort = (typeof EFFORTS)[number];
type Options = { apiKey: string; model: string; effort?: Effort; timeoutMs?: number; client?: Anthropic; onUsage?: (usage: LlmUsage) => void };

export class AnthropicProvider implements LlmProvider {
  readonly name = "Anthropic";
  readonly external = true;
  readonly model: string;
  private readonly client: Anthropic;
  private readonly effort: Options["effort"];
  private readonly timeoutMs: number;
  private readonly onUsage: Options["onUsage"];

  constructor({ apiKey, model, effort, client, timeoutMs = 600_000, onUsage }: Options) {
    this.timeoutMs = timeoutMs;
    this.onUsage = onUsage;
    this.model = model;
    this.effort = effort;
    this.client = client ?? new Anthropic({ apiKey });
  }

  /** Confirms the key and model work together. Sends no document and uses no tokens. */
  async checkAccess(): Promise<void> {
    try {
      await this.client.models.retrieve(this.model, {}, { timeout: 30_000 });
    } catch (error) {
      throw describe(error);
    }
  }

  async generate(request: LlmRequest): Promise<unknown> {
    let message: Anthropic.Message;
    // Only the schema is passed on. With the helper's parser, the SDK would fail on a refused or cut-off answer before its stop reason could be read.
    const { type, schema } = zodOutputFormat(request.schema);
    // The SDK's own timeout stops once the response starts, so a stream that stalls needs a limit of its own.
    const limit = new AbortController();
    const timer = setTimeout(() => limit.abort(), this.timeoutMs);
    try {
      message = await this.client.messages.stream({
        model: this.model,
        max_tokens: 64_000,
        system: request.system,
        messages: [{ role: "user", content: request.prompt }],
        output_config: { format: { type, schema }, ...(this.effort ? { effort: this.effort } : {}) },
      }, { signal: limit.signal }).finalMessage();
    } catch (error) {
      if (limit.signal.aborted) throw new LlmError(`The provider did not finish within ${Math.round(this.timeoutMs / 1000)} seconds. Try again, or raise ANTHROPIC_TIMEOUT_SECONDS.`);
      throw describe(error);
    } finally {
      clearTimeout(timer);
    }
    const { usage } = message;
    this.onUsage?.({ inputTokens: usage.input_tokens + (usage.cache_creation_input_tokens ?? 0) + (usage.cache_read_input_tokens ?? 0), outputTokens: usage.output_tokens });
    switch (message.stop_reason) {
      case "end_turn":
        break;
      case "refusal":
        throw new LlmError("The model declined to process this document.");
      case "max_tokens":
        throw new LlmError("The response was cut off because it was too long. Split the document and try again.");
      default:
        throw new LlmError("The model did not return a complete response.", true);
    }
    const text = message.content.filter((block) => block.type === "text").at(-1)?.text;
    if (!text) throw new LlmError("The model returned an empty response.", true);
    try {
      return JSON.parse(text);
    } catch {
      throw new LlmError("The model returned a malformed response.", true);
    }
  }
}

/** Maps provider failures to messages that never include document content. */
function describe(error: unknown): LlmError {
  if (error instanceof Anthropic.AuthenticationError) return new LlmError("The API key was rejected. Check ANTHROPIC_API_KEY.");
  if (error instanceof Anthropic.PermissionDeniedError) return new LlmError("The API key does not have access to this model.");
  if (error instanceof Anthropic.NotFoundError) return new LlmError("The model was not found. Check ANTHROPIC_MODEL.");
  if (error instanceof Anthropic.RateLimitError) return new LlmError("The provider's rate limit was reached. Wait and try again.");
  if (error instanceof Anthropic.BadRequestError) return new LlmError("The provider rejected the request. Check that the model supports structured outputs, that your data retention settings allow it, and that the account has credit.");
  if (error instanceof Anthropic.APIConnectionTimeoutError) return new LlmError("The provider took too long to respond. Try again later.");
  if (error instanceof Anthropic.APIConnectionError) return new LlmError("The provider could not be reached. Check the network connection.");
  if (error instanceof Anthropic.APIError && error.status === 529) return new LlmError("The provider is overloaded. Wait and try again.");
  if (error instanceof Anthropic.APIError) return new LlmError(`The provider returned an error${error.status ? ` (${error.status})` : ""}. Try again later.`);
  return new LlmError("The provider response could not be read.", true);
}
