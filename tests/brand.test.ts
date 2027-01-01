import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { withCurrentName } from "@/lib/brand";
import { closeDb, getDb } from "@/server/db/client";

const css = fs.readFileSync("src/app/globals.css", "utf8");
const token = (name: string) => css.match(new RegExp(`--color-${name}: (#[0-9a-fA-F]{6})`))![1]!.toLowerCase();
const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
};

describe("Glacier tokens", () => {
  it("keeps the foundation colours exactly", () => {
    expect(["brand", "ink", "canvas", "panel", "muted", "line", "tint", "deep"].map(token))
      .toEqual(["#087e89", "#12323d", "#f4fbfc", "#ffffff", "#526e78", "#cfebee", "#dcf4f5", "#101d23"]);
  });
  it.each([
    ["ink", "canvas"], ["muted", "panel"], ["muted", "canvas"], ["muted", "tint"], ["brand", "panel"], ["brand", "canvas"], ["panel", "brand"], ["brand-hover", "tint"], ["ink", "neutral-tint"],
    ["caution", "caution-tint"], ["caution", "panel"], ["danger", "danger-tint"], ["danger", "panel"], ["info", "info-tint"], ["positive", "positive-tint"], ["positive", "canvas"],
    ["brand-bright", "deep"], ["deep-muted", "deep"], ["deep-muted", "deep-raised"], ["deep", "brand-bright"],
  ])("%s text is readable on %s", (text, surface) => expect(contrast(token(text), token(surface))).toBeGreaterThanOrEqual(4.5));
  it.each(["panel", "canvas", "tint"])("form borders stand out on %s", (surface) => expect(contrast(token("control"), token(surface))).toBeGreaterThanOrEqual(3));
});

describe("the change of name", () => {
  it("uses an existing database where it is, and the new name otherwise", () => {
    const original = process.env.DATA_DIR!;
    const dir = path.join(original, "from-before");
    try {
      closeDb();
      process.env.DATA_DIR = dir;
      getDb();
      closeDb();
      expect(fs.existsSync(path.join(dir, "quorent.db"))).toBe(true);
      fs.renameSync(path.join(dir, "quorent.db"), path.join(dir, "revenuelens.db"));
      getDb();
      closeDb();
      expect(fs.readdirSync(dir).filter((f) => f.endsWith(".db"))).toEqual(["revenuelens.db"]);
    } finally {
      closeDb();
      process.env.DATA_DIR = original;
    }
  });
  it("shows stored notes under the current name", () => expect(withCurrentName("RevenueLens did not verify it.")).toBe("Quorent did not verify it."));
});
