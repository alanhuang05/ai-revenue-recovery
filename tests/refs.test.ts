import { expect, it } from "vitest";
import { refKey } from "@/lib/refs";

it.each([["Milestone M3", "M3"], ["Milestone 3", "M3"], ["CO 2", "co-2"], ["Change Order CO-2", "CO-2"], ["Change order 2", "CO-2"], ["Phase P2", "P2"], ["work package W3A", "W3A"]])("treats %s and %s as one reference", (a, b) => {
  expect(refKey(a)).toBe(refKey(b));
});
it.each([["SOW1 M1", "SOW2 M1"], ["Item A", "Item B"], ["Phase 1", "Milestone 1"], ["W3", "W3A"]])("keeps %s and %s apart", (a, b) => {
  expect(refKey(a)).not.toBe(refKey(b));
});
