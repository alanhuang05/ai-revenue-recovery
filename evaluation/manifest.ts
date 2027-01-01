/** Records the hash of every scenario file. Run with: npm run eval:manifest */
import fs from "node:fs";
import { hashScenarios, MANIFEST } from "./scenario";

fs.writeFileSync(MANIFEST, `${JSON.stringify(hashScenarios(), null, 2)}\n`);
console.log(`Recorded ${Object.keys(hashScenarios()).length} files.`);
