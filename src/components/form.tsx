"use client";

import { startTransition, useActionState, useEffect, useId, useRef } from "react";
import { useRouter } from "next/navigation";
import type { FormAction } from "@/app/action-state";
import { Icon } from "./icons";
import { buttonClass, type ButtonTone } from "./styles";

type Props = {
  action: FormAction;
  hidden?: Record<string, string>;
  submit: string;
  pendingLabel?: string;
  tone?: ButtonTone;
  size?: "sm" | "md" | "lg";
  className?: string;
  children?: React.ReactNode;
  /** Shows a dialog before submitting. */
  confirm?: { title: string; body: string };
  label?: string;
  disabled?: boolean;
  resetOnSuccess?: boolean;
};

/** A form bound to a server action. Keeps what was typed when the action fails. */
export function ActionForm({ action, hidden = {}, submit, pendingLabel, tone = "primary", size = "md", className, children, confirm, label, disabled, resetOnSuccess }: Props) {
  const [state, dispatch, pending] = useActionState(action, null);
  const form = useRef<HTMLFormElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    if (state?.ok && resetOnSuccess) form.current?.reset();
  }, [state, resetOnSuccess]);
  const send = (data: FormData) => startTransition(() => dispatch(data));

  return (
    <form
      ref={form}
      className={className}
      onSubmit={(event) => {
        event.preventDefault();
        if (confirm) dialog.current?.showModal();
        else send(new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter));
      }}
    >
      {Object.entries(hidden).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
      {children}
      <button type="submit" disabled={pending || disabled} aria-label={label} className={`${buttonClass(tone, size)} ${children ? "mt-5" : ""}`}>
        {pending && <span aria-hidden="true" className="size-3.5 animate-spin rounded-full border-2 border-current border-r-transparent" />}
        {pending ? (pendingLabel ?? "Saving…") : submit}
      </button>
      <p role="status" aria-live="polite" className={state ? "mt-2 text-sm" : "sr-only"}>
        {state?.ok === false ? <span className={tone === "onDeep" ? "text-[#f5b5b0]" : "text-danger"}>{state.error}</span> : state?.ok ? <span className="text-positive">{state.message}</span> : null}
      </p>
      {confirm && (
        <dialog ref={dialog} aria-labelledby={titleId} className="modal m-auto w-[min(28rem,calc(100vw-2rem))] rounded-panel border border-line bg-white p-6 text-ink shadow-frame">
          <h2 id={titleId} className="text-lg font-semibold">{confirm.title}</h2>
          <p className="mt-2 text-sm text-muted">{confirm.body}</p>
          <div className="mt-6 flex flex-wrap justify-end gap-2">
            <button type="button" className={buttonClass("secondary")} onClick={() => dialog.current?.close()}>Cancel</button>
            <button type="button" className={buttonClass(tone)} onClick={() => { dialog.current?.close(); if (form.current) send(new FormData(form.current)); }}>{submit}</button>
          </div>
        </dialog>
      )}
    </form>
  );
}

/** Refreshes server data while a background run is in progress. */
export function AutoRefresh({ active }: { active: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => router.refresh(), 3000);
    return () => clearInterval(timer);
  }, [active, router]);
  return null;
}

export function PrintButton() {
  return <button type="button" className={buttonClass("primary")} onClick={() => window.print()}><Icon name="report" className="size-4" />Print or save as PDF</button>;
}
