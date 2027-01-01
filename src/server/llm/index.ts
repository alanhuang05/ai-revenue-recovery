import "server-only";
import { getConfig } from "@/server/config";
import { AnthropicProvider } from "./anthropic";
import type { LlmProvider } from "./types";

export type ProviderStatus = { available: true; name: string; model: string } | { available: false; reason: string };

export function getProviderStatus(): ProviderStatus {
  const { llmProvider, anthropic } = getConfig();
  if (!llmProvider) return { available: false, reason: "No model provider is configured." };
  if (!anthropic.apiKey) return { available: false, reason: "ANTHROPIC_API_KEY is not set." };
  if (!anthropic.model) return { available: false, reason: "ANTHROPIC_MODEL is not set." };
  return { available: true, name: "Anthropic", model: anthropic.model };
}

export function createLiveProvider(): LlmProvider | null {
  const { anthropic } = getConfig();
  if (!getProviderStatus().available) return null;
  return new AnthropicProvider({ apiKey: anthropic.apiKey!, model: anthropic.model!, effort: anthropic.effort });
}
