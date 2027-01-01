import mammoth from "mammoth";
import { extractText, getDocumentProxy } from "unpdf";
import { UserError } from "@/server/errors";
import { decodeText, type Extension } from "./validate";

export type ParsedSection = { label: string; text: string };
export type ParsedDocument = { sections: ParsedSection[]; warning: string | null };

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

function htmlToText(html: string): string {
  return html
    .replace(/<\/(td|th)>\s*(?=<(td|th))/g, " | ")
    .replace(/<\/(p|li|tr|h[1-6]|table)>|<br\s*\/?>/g, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&(#x?[0-9a-f]+|\w+);/gi, (whole, code: string) => {
      if (code.startsWith("#")) return String.fromCodePoint(Number(code[1]?.toLowerCase() === "x" ? `0${code.slice(1)}` : code.slice(1)));
      return ENTITIES[code] ?? whole;
    })
    .replace(/\n(?:\s*\|)?\s*\n+/g, "\n")
    .replace(/\n \| /g, " | ")
    .trim();
}

async function parseDocx(bytes: Uint8Array): Promise<ParsedSection[]> {
  const { value } = await mammoth.convertToHtml({ buffer: Buffer.from(bytes) }, { convertImage: mammoth.images.imgElement(async () => ({ src: "" })) });
  return value.split(/(?=<h[1-6][ >])/).map((part) => htmlToText(part)).filter(Boolean)
    .map((text, index) => ({ label: /^.{1,80}$/m.exec(text)?.[0].trim() ?? `Section ${index + 1}`, text }));
}

function parseTxt(text: string): ParsedSection[] {
  const sections: ParsedSection[] = [];
  let lines: string[] = [];
  let label = "";
  const flush = () => {
    const body = lines.join("\n").trim();
    if (body) sections.push({ label: label || `Section ${sections.length + 1}`, text: body });
    lines = [];
  };
  for (const line of text.replace(/\r\n?/g, "\n").split("\n")) {
    if (/^(\d+(\.\d+)*[.)]?\s+[A-Z].{0,90}|#{1,4}\s+.{1,90}|[A-Z][A-Z0-9 &/,:-]{5,80})$/.test(line.trim())) {
      flush();
      label = line.trim().replace(/^#+\s*/, "");
    }
    lines.push(line);
  }
  flush();
  return sections;
}

/** Turns a validated file into labelled text sections. Nothing in the document is executed. */
export async function parseDocument(extension: Extension, bytes: Uint8Array): Promise<ParsedDocument> {
  let sections: ParsedSection[];
  let warning: string | null = null;
  try {
    if (extension === "pdf") {
      // pdf.js takes ownership of the buffer, so it gets a copy.
      const pdf = await getDocumentProxy(new Uint8Array(bytes));
      const { text } = await extractText(pdf, { mergePages: false });
      sections = text.map((page, index) => ({ label: `Page ${index + 1}`, text: page.trim() }));
      const blank = sections.filter((s) => !s.text).length;
      if (blank && blank < sections.length) warning = `${blank} of ${sections.length} pages have no readable text and may be scanned images.`;
    } else if (extension === "docx") sections = await parseDocx(bytes);
    else if (extension === "txt") sections = parseTxt(decodeText(bytes));
    else sections = [{ label: "Rows", text: decodeText(bytes).replace(/^\ufeff/, "") }];
  } catch (error) {
    if (error instanceof UserError) throw error;
    const name = error instanceof Error ? error.name : "";
    throw new UserError(name === "PasswordException" ? "The PDF is password protected. Remove the password and upload it again." : "The file could not be read. It may be damaged.");
  }
  sections = sections.filter((s) => s.text);
  if (!sections.length) throw new UserError("No text was found. Scanned documents need text recognition before upload.");
  return { sections, warning };
}
