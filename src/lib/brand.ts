export const BRAND = {
  name: "Quorent",
  tagline: "AI-powered revenue intelligence.",
  headline: "Find the revenue you’ve already earned.",
  description: "Quorent connects contracts, delivered work, and invoices to uncover missed billing—with evidence you can verify.",
  audience: "Built for software consultancies, development agencies and professional services firms that run fixed-fee projects.",
} as const;

const FORMER_NAME = /RevenueLens/g;

/**
 * Notes this app wrote before the rename are stored with its former name. They are shown with the current one.
 * Stored rows are left as they were. Use only on text the app generated, never on customer content.
 */
export const withCurrentName = (text: string) => text.replace(FORMER_NAME, BRAND.name);
