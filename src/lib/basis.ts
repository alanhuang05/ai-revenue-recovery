import { formatMoney } from "./money";
import type { FindingDraft } from "./reconcile";
import type { FindingType } from "./types";

/**
 * What a reviewed finding rests on. Compared on every run, so a decision is withdrawn when its support changes
 * even if the amount does not. `content` is a digest, so a deleted document leaves no text behind here.
 */
export type BasisItem = {
  kind: "terms" | "delivery" | "acceptance" | "invoice_line";
  content: string;
  /** Checks that can be gained without reopening a decision, but not lost. */
  checks: { quote: boolean; record: boolean; link: boolean };
};
export type FindingBasis = {
  type: FindingType;
  expectedMinor: number | null;
  invoicedMinor: number | null;
  differenceMinor: number | null;
  eligibility: FindingDraft["eligibility"];
  items: BasisItem[];
  /** Only for insufficient evidence, where the missing items are the finding. */
  missing: string[];
  /** Attested invoice coverage. Only for missed billing, which depends on it. */
  coverage: { start: string; end: string } | null;
};

const KIND_REASON: Record<BasisItem["kind"], string> = {
  terms: "The contract or amendment terms changed.",
  delivery: "The delivery evidence changed.",
  acceptance: "The acceptance evidence changed.",
  invoice_line: "The invoice lines or their allocation changed.",
};
const KINDS = Object.keys(KIND_REASON) as BasisItem["kind"][];

/** Why a decision made on `before` no longer holds for `after`. Empty when nothing of substance changed. */
export function basisChanges(before: FindingBasis, after: FindingBasis, currency: string): string[] {
  const reasons: string[] = [];
  const amount = (minor: number | null) => (minor === null ? "no amount" : formatMoney(minor, currency));
  if (before.type !== after.type) reasons.push("The type of finding changed.");
  if (before.differenceMinor !== after.differenceMinor) reasons.push(`The result changed from ${amount(before.differenceMinor)} to ${amount(after.differenceMinor)}.`);
  else if (before.expectedMinor !== after.expectedMinor || before.invoicedMinor !== after.invoicedMinor) reasons.push("The expected and invoiced amounts changed, although the difference did not.");
  if (before.eligibility !== after.eligibility) reasons.push("The state of the billing condition changed.");

  let lost = false;
  for (const kind of KINDS) {
    const pool = before.items.filter((i) => i.kind === kind);
    let changed = false;
    for (const item of after.items.filter((i) => i.kind === kind)) {
      const index = pool.findIndex((i) => i.content === item.content);
      if (index < 0) { changed = true; continue; }
      const [previous] = pool.splice(index, 1);
      lost ||= (["quote", "record", "link"] as const).some((check) => previous!.checks[check] && !item.checks[check]);
    }
    if (changed || pool.length) reasons.push(KIND_REASON[kind]);
  }
  if (lost) reasons.push("A supporting record or link that had been checked no longer is.");
  if (after.missing.some((m) => !before.missing.includes(m))) reasons.push("Further information is now missing.");
  if (before.coverage && after.coverage && (after.coverage.start > before.coverage.start || after.coverage.end < before.coverage.end)) {
    reasons.push("The attested invoice coverage is narrower.");
  }
  return reasons;
}
