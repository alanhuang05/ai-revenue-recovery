import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import { getConfig } from "./config";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const KEY = /^[0-9a-f-]{36}\.(pdf|docx|txt|csv)$/;

/** Paths are built only from generated identifiers. Uploaded filenames are never used. */
function resolveInside(projectId: string, key?: string): string {
  if (!UUID.test(projectId) || (key !== undefined && !KEY.test(key))) throw new Error("Invalid storage path");
  const root = path.join(getConfig().dataDir, "uploads");
  const target = path.resolve(root, projectId, key ?? "");
  if (!target.startsWith(root + path.sep)) throw new Error("Invalid storage path");
  return target;
}

export async function saveFile(projectId: string, key: string, bytes: Uint8Array): Promise<void> {
  const target = resolveInside(projectId, key);
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, bytes, { flag: "wx" });
}
export async function removeFile(projectId: string, key: string): Promise<void> {
  await fs.rm(resolveInside(projectId, key), { force: true });
}
export async function removeProjectFiles(projectId: string): Promise<void> {
  await fs.rm(resolveInside(projectId), { recursive: true, force: true });
}
