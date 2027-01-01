/** Brings the ways a document names one obligation to a common form: "Milestone M3", "Milestone 3" and "M3" all give "m3". */
export function refKey(ref: string): string {
  return ref.toLowerCase().trim()
    .replace(/^(milestone|change\s*(?:order|request)|phase|item|work\s*package|variation|deliverable)\s+(?=[a-z]{1,4}[-\s]?\d)/, "")
    .replace(/milestone/g, "m").replace(/change\s*order/g, "co").replace(/[^a-z0-9]/g, "");
}
