"use client";
import { buttonClass } from "@/components/styles";
import { Notice } from "@/components/ui";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="mx-auto max-w-xl px-5 py-20">
      <h1 className="page-title">This page could not be loaded</h1>
      <div className="mt-4 mb-6"><Notice tone="danger">Your data has not been changed. Check the terminal running Quorent for configuration errors.</Notice></div>
      <button className={buttonClass()} onClick={reset}>Try again</button>
    </main>
  );
}
