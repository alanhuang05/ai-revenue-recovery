import { describe, expect, it } from "vitest";
import { locateQuote, quoteContainsAmount } from "@/lib/quotes";

const sections = [
  { id: "p1", text: "The Customer’s fee is\n  $15,000.00, billable on written   acceptance. The supplier shall" },
  { id: "p2", text: "deliver the final report by June." },
];

describe("quotation checks", () => {
  it("accepts an exact quotation despite line breaks and typographic quotes", () => {
    expect(locateQuote("The Customer's fee is $15,000.00, billable on written acceptance.", sections)).toEqual({ sectionId: "p1" });
  });
  it("finds a quotation that crosses a page break", () => {
    expect(locateQuote("The supplier shall deliver the final report", sections)).toEqual({ sectionId: "p1" });
  });
  it.each([
    ["a changed amount", "The Customer's fee is $16,000.00, billable on written acceptance."],
    ["a paraphrase", "The fee of the customer is $15,000.00"],
    ["joined passages", "The Customer's fee is $15,000.00 deliver the final report"],
    ["a trivial fragment", "fee is"],
    ["an empty quotation", ""],
  ])("rejects %s", (_, quote) => expect(locateQuote(quote, sections)).toBeNull());

  it("checks that the amount appears in the quotation", () => {
    expect(quoteContainsAmount("Fee: $15,000.00.", 1500000, "USD")).toBe(true);
    expect(quoteContainsAmount("The fee falls by 2,500.", -250000, "USD")).toBe(true);
    expect(quoteContainsAmount("Fee: $15,000.00.", 150000, "USD")).toBe(false);
  });
});
