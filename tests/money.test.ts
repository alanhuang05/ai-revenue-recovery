import { describe, expect, it } from "vitest";
import { parseDate } from "@/lib/dates";
import { formatMoney, parseMoney, sumMinor, toDecimalString } from "@/lib/money";

const minor = (text: string, currency = "USD") => {
  const result = parseMoney(text, currency);
  return result.ok ? result.minor : null;
};

describe("money", () => {
  it.each([
    ["15000", 1500000], ["$15,000.00", 1500000], ["0.10", 10], ["(1,500.00)", -150000], ["-1,500.5", -150050],
    ["-$20", -2000], ["USD 1,234.56", 123456], ["1234.56 USD", 123456], ["\u22125.00", -500], ["1.100", 110], ["0", 0],
  ])("parses %s", (text, expected) => expect(minor(text)).toBe(expected));

  it.each(["", "abc", "1.234,56", "1,23.00", "12,34", "1.005", "--5", "(-5)", "EUR 5", "1e5", "99999999999999999"])("rejects %s", (text) => {
    expect(minor(text)).toBeNull();
  });

  it("is exact where floating point is not", () => {
    expect(0.1 + 0.2).not.toBe(0.3);
    expect(sumMinor([minor("0.10")!, minor("0.20")!])).toBe(minor("0.30"));
    expect(minor("1.15")).toBe(115);
    expect(minor("90071992547409.91")).toBe(Number.MAX_SAFE_INTEGER);
  });

  it("refuses totals beyond the safe integer range", () => {
    expect(() => sumMinor([Number.MAX_SAFE_INTEGER, 1])).toThrow();
  });

  it("formats with the currency's own precision", () => {
    expect(formatMoney(2300000, "USD")).toBe("$23,000.00");
    expect(formatMoney(-5, "USD")).toBe("−$0.05");
    expect(formatMoney(1500, "JPY")).toBe("¥1,500");
    expect(toDecimalString(-150050, "USD")).toBe("-1500.50");
  });
});

describe("dates", () => {
  it("follows the chosen format and never guesses", () => {
    expect(parseDate("03/04/2026", "mdy")).toBe("2026-03-04");
    expect(parseDate("03/04/2026", "dmy")).toBe("2026-04-03");
    expect(parseDate("03/04/2026", "iso")).toBeNull();
    expect(parseDate("2026-02-30", "iso")).toBeNull();
    expect(parseDate("13/13/2026", "mdy")).toBeNull();
  });
});
