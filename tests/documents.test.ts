import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseDocument } from "@/server/parsing/parse";
import { cleanFilename, validateUpload } from "@/server/parsing/validate";

const demo = (name: string) => new Uint8Array(fs.readFileSync(path.join("demo", "acme", name)));
const bytes = (text: string) => new TextEncoder().encode(text);
const MAX = 1024 * 1024;

describe("upload validation", () => {
  it("accepts each supported type", async () => {
    expect(await validateUpload("a.pdf", demo("01-statement-of-work.pdf"), MAX)).toBe("pdf");
    expect(await validateUpload("a.DOCX", demo("02-change-order-1.docx"), MAX)).toBe("docx");
    expect(await validateUpload("a.txt", bytes("hello"), MAX)).toBe("txt");
  });
  it.each([
    ["an unsupported type", "a.exe", bytes("MZ"), /Unsupported/], ["no extension", "pdf", bytes("%PDF-"), /Unsupported/],
    ["an empty file", "a.txt", bytes(""), /empty/], ["a large file", "a.txt", bytes("x".repeat(MAX + 1)), /larger/],
    ["a false PDF", "a.pdf", bytes("hello"), /not a PDF/], ["a false DOCX", "a.docx", bytes("PK hello"), /not a Word/],
    ["binary text", "a.txt", new Uint8Array([65, 0, 66]), /plain text/],
  ])("rejects %s", async (_, name, content, message) => {
    await expect(validateUpload(name, content, MAX)).rejects.toThrow(message);
  });
  it("strips paths and control characters from names", () => {
    expect(cleanFilename("../../etc/pass\u0000wd.txt")).toBe("passwd.txt");
    expect(cleanFilename("C:\\temp\\sow.pdf")).toBe("sow.pdf");
  });
});

describe("parsing", () => {
  it("keeps PDF page boundaries", async () => {
    const { sections } = await parseDocument("pdf", demo("01-statement-of-work.pdf"));
    expect(sections.map((s) => s.label)).toEqual(["Page 1", "Page 2", "Page 3"]);
    expect(sections[1]?.text).toContain("Milestone M4");
  });
  it("splits DOCX files at headings", async () => {
    const { sections } = await parseDocument("docx", demo("02-change-order-1.docx"));
    expect(sections.map((s) => s.label)).toEqual(["Change Order CO-1", "Change", "Billing", "Signatures"]);
    expect(sections[1]?.text).not.toMatch(/<\w/);
  });
  it("splits text files at headings", async () => {
    const { sections } = await parseDocument("txt", bytes("1. Scope\nWork.\n\n2. Fees\n$5"));
    expect(sections).toEqual([{ label: "1. Scope", text: "1. Scope\nWork." }, { label: "2. Fees", text: "2. Fees\n$5" }]);
  });
  it("explains damaged and empty files", async () => {
    await expect(parseDocument("pdf", bytes("%PDF-1.7 broken"))).rejects.toThrow(/could not be read/);
    await expect(parseDocument("txt", bytes("  \n "))).rejects.toThrow(/No text was found/);
  });
});
