import "server-only";
import { getConfig } from "@/server/config";
import { AnthropicProvider, EFFORTS, type Effort } from "./anthropic";
import type { LlmUsage } from "./types";

export type ProviderStatus = { available: true; name: string; model: string } | { available: false; reason: string };

/** Reports every configuration mistake in words. Never includes the key. */
export function getProviderStatus(): ProviderStatus {
  const { llmProvider, anthropic } = getConfig();
  if (!llmProvider) return { available: false, reason: "No model provider is configured." };
  if (llmProvider !== "anthropic") return { available: false, reason: "LLM_PROVIDER is set to a provider that is not supported. The only supported value is anthropic." };
  if (!anthropic.apiKey) return { available: false, reason: "ANTHROPIC_API_KEY is not set." };
  if (!anthropic.model) return { available: false, reason: "ANTHROPIC_MODEL is not set." };
  if (anthropic.effort && !EFFORTS.includes(anthropic.effort as Effort)) return { available: false, reason: `ANTHROPIC_EFFORT must be one of ${EFFORTS.join(", ")}, or empty.` };
  if (timeoutSeconds() === null) return { available: false, reason: "ANTHROPIC_TIMEOUT_SECONDS must be a whole number from 10 to 3600, or empty." };
  return { available: true, name: "Anthropic", model: anthropic.model };
}

function timeoutSeconds(): number | null {
  const value = getConfig().anthropic.timeoutSeconds ?? "600";
  return /^\d{2,4}$/.test(value) && Number(value) >= 10 && Number(value) <= 3600 ? Number(value) : null;
}

/** The one configured provider, or null. There is no fallback to another provider or model. */
export function createLiveProvider(options: { onUsage?: (usage: LlmUsage) => void } = {}): AnthropicProvider | null {
  const { anthropic } = getConfig();
  if (!getProviderStatus().available) return null;
  return new AnthropicProvider({
    apiKey: anthropic.apiKey!, model: anthropic.model!, effort: anthropic.effort as Effort | undefined, timeoutMs: timeoutSeconds()! * 1000, onUsage: options.onUsage,
  });
}
