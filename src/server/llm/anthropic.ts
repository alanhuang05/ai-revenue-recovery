import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { LlmError, type LlmProvider, type LlmRequest } from "./types";

type Options = { apiKey: string; model: string; effort?: "low" | "medium" | "high" | "xhigh" | "max"; client?: Anthropic };

export class AnthropicProvider implements LlmProvider {
  readonly name = "Anthropic";
  readonly external = true;
  readonly model: string;
  private readonly client: Anthropic;
  private readonly effort: Options["effort"];

  constructor({ apiKey, model, effort, client }: Options) {
    this.model = model;
    this.effort = effort;
    this.client = client ?? new Anthropic({ apiKey });
  }

  async generate(request: LlmRequest): Promise<unknown> {
    let message: Anthropic.Message;
    try {
      message = await this.client.messages.stream({
        model: this.model,
        max_tokens: 64_000,
        system: request.system,
        messages: [{ role: "user", content: request.prompt }],
        output_config: { format: zodOutputFormat(request.schema), ...(this.effort ? { effort: this.effort } : {}) },
      }).finalMessage();
    } catch (error) {
      throw describe(error);
    }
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
  if (error instanceof Anthropic.BadRequestError) return new LlmError("The provider rejected the request. Check that the model supports structured outputs.");
  if (error instanceof Anthropic.APIConnectionError) return new LlmError("The provider could not be reached. Check the network connection.");
  if (error instanceof Anthropic.APIError) return new LlmError(`The provider returned an error${error.status ? ` (${error.status})` : ""}. Try again later.`);
  return new LlmError("The provider response could not be read.", true);
}
