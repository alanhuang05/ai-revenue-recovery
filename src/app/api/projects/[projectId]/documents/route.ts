import { NextResponse } from "next/server";
import { DOCUMENT_CATEGORIES, type DocumentCategory } from "@/lib/types";
import { getConfig } from "@/server/config";
import { NotFoundError, UserError } from "@/server/errors";
import { addDocument } from "@/server/services/documents";

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

/** Accepts one file per request, so one bad file cannot affect the others. */
export async function POST(request: Request, { params }: { params: Promise<{ projectId: string }> }) {
  const origin = request.headers.get("origin");
  if (!origin || !URL.canParse(origin) || new URL(origin).host !== request.headers.get("host")) return fail("Cross-site uploads are not allowed.", 403);
  const { maxUploadBytes, maxUploadMb } = getConfig();
  const length = Number(request.headers.get("content-length"));
  if (!length) return fail("The upload size is missing.", 411);
  if (length > maxUploadBytes + 64 * 1024) return fail(`The file is larger than the ${maxUploadMb} MB limit.`, 413);
  try {
    const form = await request.formData();
    const file = form.get("file");
    const category = form.get("category") as DocumentCategory;
    if (!(file instanceof File)) return fail("Choose a file.", 400);
    if (!DOCUMENT_CATEGORIES.includes(category)) return fail("Choose a document category.", 400);
    const document = await addDocument((await params).projectId, { filename: file.name, bytes: new Uint8Array(await file.arrayBuffer()), category });
    return NextResponse.json({ id: document.id, warning: document.parseStatus === "failed" ? `Uploaded, but not readable. ${document.parseMessage}` : document.parseMessage ?? undefined }, { status: 201 });
  } catch (error) {
    if (error instanceof NotFoundError) return fail(error.message, 404);
    if (error instanceof UserError) return fail(error.message, 400);
    console.error("Upload failed:", error instanceof Error ? error.name : "unknown error");
    return fail("The file could not be saved.", 500);
  }
}
