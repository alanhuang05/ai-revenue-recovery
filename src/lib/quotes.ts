import { parseMoney } from "./money";

/** Removes differences introduced by text extraction. Words, digits and their order must still match. */
export function normalizeText(text: string): string {
  return text
    .normalize("NFKC")
    .replace(/[\u2018\u2019\u201b]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2010-\u2015\u2212]/g, "-")
    .replace(/[\u00ad\u200b-\u200d\ufeff]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export type SectionText = { id: string; text: string };
export const MIN_QUOTE_LENGTH = 12;

/**
 * Finds the section containing a quotation. Returns null when the source does not contain it.
 * A quotation that runs across a page break is attributed to the page it starts on.
 */
export function locateQuote(quote: string, sections: readonly SectionText[]): { sectionId: string } | null {
  const needle = normalizeText(quote);
  if (needle.length < MIN_QUOTE_LENGTH) return null;
  const haystacks = sections.map((section) => normalizeText(section.text));
  for (const [index, haystack] of haystacks.entries()) {
    if (haystack.includes(needle)) return { sectionId: sections[index]!.id };
  }
  for (let index = 0; index + 1 < haystacks.length; index += 1) {
    if (`${haystacks[index]} ${haystacks[index + 1]}`.includes(needle)) return { sectionId: sections[index]!.id };
  }
  return null;
}

/** True when some number written in the quotation equals the amount. Sign is ignored. */
export function quoteContainsAmount(quote: string, minor: number, currency: string): boolean {
  for (const match of normalizeText(quote).matchAll(/\d[\d,]*(?:\.\d+)?/g)) {
    const parsed = parseMoney(match[0].replace(/,+$/, ""), currency);
    if (parsed.ok && parsed.minor === Math.abs(minor)) return true;
  }
  return false;
}
