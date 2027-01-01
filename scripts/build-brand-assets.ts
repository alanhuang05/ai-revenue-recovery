/** Writes the static brand files from the shapes in src/components/brand/logo.tsx. Run with: npm run brand:build */
import fs from "node:fs";
import path from "node:path";
import { MARK, WORDMARK } from "../src/components/brand/logo";

const out = path.join(process.cwd(), "public", "brand");
fs.mkdirSync(out, { recursive: true });
const mark = (ring: string, tail: string) => `<g stroke-width="${MARK.stroke}"><path d="${MARK.ring}" stroke="${ring}"/><path d="${MARK.tail}" stroke="${tail}"/></g>`;
const svg = (viewBox: string, body: string, label = "Quorent") => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" fill="none" role="img" aria-label="${label}">${body}</svg>\n`;
const lockup = (ink: string, accent: string) => svg(`0 0 ${WORDMARK.width + 30} 36`,
  `<g transform="translate(0 2)">${mark(ink, accent)}</g><g transform="translate(36 0)" stroke="${ink}" stroke-width="${WORDMARK.stroke}">${WORDMARK.paths.map((d) => `<path d="${d}"/>`).join("")}</g>`);

const files = {
  "public/brand/quorent-mark.svg": svg("0 0 32 32", mark("#12323d", "#087e89")),
  "public/brand/quorent-mark-on-dark.svg": svg("0 0 32 32", mark("#ffffff", "#5cc6cf")),
  "public/brand/quorent-logo.svg": lockup("#12323d", "#087e89"),
  "public/brand/quorent-logo-on-dark.svg": lockup("#ffffff", "#5cc6cf"),
  // The browser tab is small and may be light or dark, so the mark sits on its own tile.
  "src/app/icon.svg": svg("0 0 32 32", `<rect width="32" height="32" rx="7" fill="#12323d"/><g transform="translate(4.2 4.2) scale(.74)">${mark("#ffffff", "#5cc6cf").replace(`"${MARK.stroke}"`, '"4.6"')}</g>`),
};
for (const [file, body] of Object.entries(files)) fs.writeFileSync(path.join(process.cwd(), file), body);
console.log(`Wrote ${Object.keys(files).length} files.`);
