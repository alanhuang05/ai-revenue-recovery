"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { CATEGORY_LABEL } from "@/lib/labels";
import { DOCUMENT_CATEGORIES, type DocumentCategory } from "@/lib/types";
import { Icon } from "./icons";
import { buttonClass } from "./styles";

export function FileBadge({ extension }: { extension: string }) {
  return <span aria-hidden="true" className="flex h-9 w-11 shrink-0 items-center justify-center rounded-[5px] border border-line bg-canvas font-mono text-[11px] font-medium text-brand-hover uppercase">{extension.slice(0, 4)}</span>;
}

type Item = { key: number; file: File; category: DocumentCategory | ""; state: "ready" | "sending" | "done" | "failed"; message?: string };
let nextKey = 0;

export function Uploader({ projectId, maxMb }: { projectId: string; maxMb: number }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const patch = (key: number, change: Partial<Item>) => setItems((list) => list.map((i) => (i.key === key ? { ...i, ...change } : i)));
  const add = (files: FileList | null) => {
    const added = [...(files ?? [])].map((file): Item => {
      const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
      const problem = !["pdf", "docx", "txt", "csv"].includes(extension) ? "Unsupported file type. Use PDF, DOCX, TXT or CSV."
        : file.size > maxMb * 1024 * 1024 ? `Larger than the ${maxMb} MB limit.` : file.size === 0 ? "The file is empty." : undefined;
      return { key: nextKey++, file, category: extension === "csv" ? "invoice_export" : "", state: problem ? "failed" : "ready", message: problem };
    });
    setItems((list) => [...list.filter((i) => i.state !== "done"), ...added]);
    if (input.current) input.current.value = "";
  };
  const ready = items.filter((i) => i.state === "ready");

  async function upload() {
    setBusy(true);
    for (const item of ready) {
      patch(item.key, { state: "sending" });
      const body = new FormData();
      body.set("category", item.category);
      body.set("file", item.file);
      try {
        const response = await fetch(`/api/projects/${projectId}/documents`, { method: "POST", body });
        const result = (await response.json()) as { error?: string; warning?: string };
        patch(item.key, response.ok ? { state: "done", message: result.warning ?? "Uploaded and read." } : { state: "failed", message: result.error ?? "Upload failed." });
      } catch {
        patch(item.key, { state: "failed", message: "Upload failed. Check that Quorent is still running." });
      }
    }
    setBusy(false);
    router.refresh();
  }

  return (
    <div>
      <label className={`relative flex flex-col items-center rounded-panel border border-dashed px-4 py-9 text-center transition-colors duration-150 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand ${over ? "border-brand bg-tint" : "border-control bg-canvas hover:border-brand hover:bg-hover"}`}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); add(e.dataTransfer.files); }}>
        <span className="mb-3 flex size-11 items-center justify-center rounded-control bg-white text-brand shadow-[0_0_0_1px_var(--color-line)]"><Icon name="upload" className="size-5" /></span>
        <span className="font-semibold">Drop files here, or <span className="text-brand underline decoration-brand/35 underline-offset-[3px]">choose files</span></span>
        <span className="mt-1 block text-sm text-muted">PDF, DOCX, TXT or CSV, up to {maxMb} MB each. Files stay on this computer.</span>
        <input ref={input} type="file" multiple accept=".pdf,.docx,.txt,.csv" className="sr-only" onChange={(e) => add(e.target.files)} />
      </label>
      {items.length > 0 && (
        <>
          <ul className="mt-4 divide-y divide-line overflow-hidden rounded-control border border-line">
            {items.map((item) => (
              <li key={item.key} className="grid gap-3 px-4 py-3 sm:grid-cols-[1fr_18rem_auto] sm:items-center">
                <div className="flex min-w-0 items-center gap-3"><FileBadge extension={item.file.name.split(".").pop() ?? ""} /><div className="min-w-0">
                  <p className="truncate font-medium">{item.file.name}</p>
                  <p role="status" className={`text-sm ${item.state === "failed" ? "text-danger" : item.state === "done" ? "text-positive" : "text-muted"}`}>
                    {item.state === "sending" ? "Uploading and reading…" : item.message ?? (item.category ? "Ready" : "Choose a category")}
                  </p>
                </div></div>
                <select aria-label={`Category for ${item.file.name}`} className="field !mt-0" value={item.category} disabled={item.state !== "ready"} onChange={(e) => patch(item.key, { category: e.target.value as DocumentCategory })}>
                  <option value="">Choose a category</option>
                  {DOCUMENT_CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
                </select>
                <button type="button" className={buttonClass("secondary", "sm")} disabled={busy} onClick={() => setItems((l) => l.filter((i) => i.key !== item.key))} aria-label={`Clear ${item.file.name} from the list`}>Clear</button>
              </li>
            ))}
          </ul>
          <button type="button" className={`${buttonClass()} mt-4`} disabled={busy || !ready.length || ready.some((i) => !i.category)} onClick={upload}>
            {busy ? "Uploading…" : `Upload ${ready.length} ${ready.length === 1 ? "file" : "files"}`}
          </button>
        </>
      )}
    </div>
  );
}
