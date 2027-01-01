import { describe, expect, it } from "vitest";
import { availableActions, totalFindings, transition } from "@/lib/review";

describe("review transitions", () => {
  it("requires confirmation before money is resolved", () => {
    expect(() => transition("needs_review", "resolve", "underbilled")).toThrow();
    expect(transition("needs_review", "confirm", "underbilled")).toBe("confirmed");
    expect(transition("confirmed", "resolve", "underbilled")).toBe("resolved");
  });
  it("lets an evidence gap be closed directly", () => {
    expect(transition("needs_review", "resolve", "insufficient_evidence")).toBe("resolved");
  });
  it("only allows closed findings to be reopened", () => {
    expect(availableActions("dismissed", "underbilled")).toEqual(["reopen"]);
    expect(availableActions("resolved", "scope_exposure")).toEqual(["reopen"]);
    expect(transition("resolved", "reopen", "underbilled")).toBe("needs_review");
  });
});

describe("totals", () => {
  it("separates potential, confirmed and resolved and leaves out non-monetary and retired findings", () => {
    const f = (type: Parameters<typeof transition>[2], reviewStatus: Parameters<typeof transition>[0], differenceMinor: number | null, isCurrent = true) => ({ type, reviewStatus, differenceMinor, isCurrent });
    expect(totalFindings([
      f("underbilled", "needs_review", 1), f("underbilled", "deferred", 2), f("unbilled_amendment", "confirmed", 4), f("missing_milestone_invoice", "resolved", 8),
      f("underbilled", "dismissed", 16), f("insufficient_evidence", "confirmed", 32), f("scope_exposure", "needs_review", null), f("underbilled", "confirmed", 64, false),
    ])).toEqual({ potentialMinor: 3, confirmedMinor: 4, resolvedMinor: 8, dismissedMinor: 16, identifiedMinor: 15, needsReview: 2, reviewed: 5, resolved: 1 });
  });
});
