import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll } from "vitest";
import { closeDb } from "@/server/db/client";

// Every test file gets its own empty database and upload directory.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "quorent-test-"));
process.env.DATA_DIR = dir;
process.env.OPERATOR_NAME = "Test operator";
for (const key of ["LLM_PROVIDER", "ANTHROPIC_API_KEY", "ANTHROPIC_MODEL", "ANTHROPIC_EFFORT", "ANTHROPIC_TIMEOUT_SECONDS"]) delete process.env[key];

afterAll(() => {
  closeDb();
  fs.rmSync(dir, { recursive: true, force: true });
});
