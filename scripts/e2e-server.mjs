// Starts the production build on its own port with an empty database, used only by the browser tests.
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
const port = process.argv[2];
if (!/^\d+$/.test(port ?? "")) throw new Error("Usage: node scripts/e2e-server.mjs <port>");
const dataDir = path.join(process.cwd(), ".e2e-data", port);
fs.rmSync(dataDir, { recursive: true, force: true });
const env = { ...process.env, DATA_DIR: dataDir, LLM_PROVIDER: "", ANTHROPIC_API_KEY: "", OPERATOR_NAME: "Test operator" };
if (port === "3103") {
  // A local stand-in for the Anthropic API that returns one fixed contract extraction.
  const answer = JSON.stringify({
    title: "Services agreement", effective_date: null, execution_observation: null,
    obligations: [{ ref: "M1", description: "API build", trigger: "acceptance", condition: "Written acceptance", amount: "10000.00", currency: "USD", due_date: null, clause: null, quote: "Milestone M1, API build. Fee: $10,000.00, billable on written acceptance.", change_type: null, target_ref: null, note: null }],
  });
  const events = [
    { type: "message_start", message: { id: "m", type: "message", role: "assistant", model: "stand-in-model", content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } },
    { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
    { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: answer } },
    { type: "content_block_stop", index: 0 },
    { type: "message_delta", delta: { stop_reason: "end_turn", stop_sequence: null }, usage: { output_tokens: 1 } },
    { type: "message_stop" },
  ];
  const api = http.createServer((request, response) => {
    request.resume().on("end", () => {
      response.writeHead(200, { "content-type": "text/event-stream" });
      response.end(events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join(""));
    });
  });
  await new Promise((resolve) => api.listen(0, "127.0.0.1", resolve));
  Object.assign(env, { LLM_PROVIDER: "anthropic", ANTHROPIC_API_KEY: "stand-in", ANTHROPIC_MODEL: "stand-in-model", ANTHROPIC_BASE_URL: `http://127.0.0.1:${api.address().port}` });
}
const child = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", port], {
  stdio: "inherit", env,
});
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
child.on("exit", (code) => process.exit(code ?? 0));
