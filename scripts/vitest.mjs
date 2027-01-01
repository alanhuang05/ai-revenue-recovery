// VS Code terminals on Windows can start in "c:\", which makes Vitest load itself twice. Normalise the drive letter first.
import { spawnSync } from "node:child_process";
import path from "node:path";
const cwd = process.cwd().replace(/^[a-z]:/, (drive) => drive.toUpperCase());
const args = [path.join(cwd, "node_modules/vitest/vitest.mjs"), ...process.argv.slice(2)];
process.exit(spawnSync(process.execPath, args, { cwd, stdio: "inherit" }).status ?? 1);
