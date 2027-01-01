import "server-only";
import path from "node:path";
import { z } from "zod";

const blank = (value: unknown) => (value === "" ? undefined : value);
const schema = z.object({
  DATA_DIR: z.preprocess(blank, z.string().default("./data")),
  OPERATOR_NAME: z.preprocess(blank, z.string().max(80).default("Local operator")),
  MAX_UPLOAD_MB: z.preprocess(blank, z.coerce.number().int().min(1).max(100).default(15)),
  LLM_PROVIDER: z.preprocess(blank, z.string().trim().toLowerCase().optional()),
  ANTHROPIC_API_KEY: z.preprocess(blank, z.string().trim().optional()),
  ANTHROPIC_MODEL: z.preprocess(blank, z.string().trim().optional()),
  ANTHROPIC_EFFORT: z.preprocess(blank, z.string().trim().toLowerCase().optional()),
  ANTHROPIC_TIMEOUT_SECONDS: z.preprocess(blank, z.string().trim().optional()),
});

/** Model settings are kept as text here and checked in src/server/llm, so a mistake in them is explained there and never stops the app. */
export function getConfig() {
  const env = schema.parse(process.env);
  return {
    dataDir: path.resolve(/* turbopackIgnore: true */ process.cwd(), env.DATA_DIR),
    operator: env.OPERATOR_NAME,
    maxUploadBytes: env.MAX_UPLOAD_MB * 1024 * 1024,
    maxUploadMb: env.MAX_UPLOAD_MB,
    llmProvider: env.LLM_PROVIDER,
    anthropic: { apiKey: env.ANTHROPIC_API_KEY, model: env.ANTHROPIC_MODEL, effort: env.ANTHROPIC_EFFORT, timeoutSeconds: env.ANTHROPIC_TIMEOUT_SECONDS },
  };
}
