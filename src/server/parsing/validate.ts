import JSZip from "jszip";
import { UserError } from "@/server/errors";

export const EXTENSIONS = ["pdf", "docx", "txt", "csv"] as const;
export type Extension = (typeof EXTENSIONS)[number];
const MAX_DOCX_UNCOMPRESSED = 200 * 1024 * 1024;

/** Display name only. Strips any path and control characters. */
export function cleanFilename(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "";
  return base.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, "").trim().slice(0, 160) || "document";
}

export function decodeText(bytes: Uint8Array): string {
  if (bytes.includes(0)) throw new UserError("This is not a plain text file. Save it with UTF-8 encoding and try again.");
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

/** Checks extension, size and actual content. The browser's declared type is ignored. */
export async function validateUpload(filename: string, bytes: Uint8Array, maxBytes: number): Promise<Extension> {
  const extension = filename.split(".").pop()?.toLowerCase() as Extension;
  if (!filename.includes(".") || !EXTENSIONS.includes(extension)) throw new UserError("Unsupported file type. Upload a PDF, DOCX, TXT or CSV file.");
  if (bytes.length === 0) throw new UserError("The file is empty.");
  if (bytes.length > maxBytes) throw new UserError(`The file is larger than the ${Math.round(maxBytes / 1024 / 1024)} MB limit.`);
  if (extension === "pdf") {
    if (new TextDecoder("latin1").decode(bytes.subarray(0, 1024)).indexOf("%PDF-") < 0) throw new UserError("The file has a .pdf extension but is not a PDF.");
  } else if (extension === "docx") {
    let zip: JSZip;
    try {
      zip = await JSZip.loadAsync(bytes);
    } catch {
      throw new UserError("The file has a .docx extension but is not a Word document.");
    }
    if (!zip.file("word/document.xml")) throw new UserError("The file has a .docx extension but is not a Word document.");
    const size = Object.values(zip.files).reduce((sum, f) => sum + ((f as unknown as { _data?: { uncompressedSize?: number } })._data?.uncompressedSize ?? 0), 0);
    if (size > MAX_DOCX_UNCOMPRESSED) throw new UserError("The Word document expands to an unsafe size and was rejected.");
  } else {
    decodeText(bytes);
  }
  return extension;
}
