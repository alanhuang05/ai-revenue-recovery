"use client";
import { buttonClass } from "@/components/styles";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="mx-auto max-w-xl px-5 py-20">
      <h1 className="font-serif text-2xl font-medium">This page could not be loaded</h1>
      <p className="mt-2 mb-5">Your data has not been changed. Check the terminal running RevenueLens for configuration errors.</p>
      <button className={buttonClass()} onClick={reset}>Try again</button>
    </main>
  );
}
