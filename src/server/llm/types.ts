import type { z } from "zod";

export type LinkItem = { alias: string; kind: "obligation" | "delivery" | "acceptance" | "invoice_line"; text: string; ref?: string };
export type LlmRequest = {
  task: "contract" | "evidence" | "links";
  system: string;
  prompt: string;
  schema: z.ZodType;
  /** Identifies the source file. Used by the fixture provider to refuse anything it does not know. */
  documentSha256?: string;
  linkItems?: LinkItem[];
};

/** What one provider call used. Reported even when the answer is then refused or unusable, because it is still billed. */
export type LlmUsage = { inputTokens: number; outputTokens: number };

/** Returns parsed but unvalidated JSON. The pipeline validates every response itself. */
export interface LlmProvider {
  readonly name: string;
  readonly model: string;
  /** True when content leaves this machine, which requires the operator's authorisation. */
  readonly external: boolean;
  generate(request: LlmRequest): Promise<unknown>;
}

export class LlmError extends Error {
  override name = "LlmError";
  constructor(message: string, readonly retryable = false) {
    super(message);
  }
}
