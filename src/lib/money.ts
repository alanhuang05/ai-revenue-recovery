/**
 * Money is an integer number of minor units. Strings are parsed digit by digit;
 * nothing here converts a decimal amount through a floating-point number.
 */
const EXPONENT: Record<string, number> = {
  USD: 2, EUR: 2, GBP: 2, CAD: 2, AUD: 2, NZD: 2, CHF: 2, SEK: 2, NOK: 2, DKK: 2, SGD: 2, HKD: 2, INR: 2, ZAR: 2,
  PLN: 2, CZK: 2, BRL: 2, MXN: 2, ILS: 2, AED: 2, JPY: 0, KRW: 0,
};
export const SUPPORTED_CURRENCIES = Object.keys(EXPONENT);

export function isSupportedCurrency(code: string): boolean {
  return Object.hasOwn(EXPONENT, code);
}

function exponentOf(currency: string): number {
  const exponent = EXPONENT[currency];
  if (exponent === undefined) throw new Error(`Unsupported currency: ${currency}`);
  return exponent;
}

export type MoneyParse = { ok: true; minor: number } | { ok: false; error: string };

/** Accepts 1234.5, $1,234.50, (1,234.50), -1,234.50 and "USD 1,234.50". Rejects anything ambiguous. */
export function parseMoney(input: string, currency: string): MoneyParse {
  const exponent = exponentOf(currency);
  let text = input.trim().replace(/[\u2212\u2013]/g, "-").replace(/\u00a0/g, " ");
  if (!text) return { ok: false, error: "Amount is empty" };
  let negative = false;
  if (/^\(.*\)$/.test(text)) {
    negative = true;
    text = text.slice(1, -1).trim();
  }
  const code = /^(-?\s*)?([A-Za-z]{3})\s*(?=[-\d$€£¥])|([A-Za-z]{3})$/.exec(text);
  const found = (code?.[2] ?? code?.[3])?.toUpperCase();
  if (found) {
    if (found !== currency) return { ok: false, error: `Amount is in ${found}, expected ${currency}` };
    text = text.replace(new RegExp(found, "i"), "").trim();
  }
  text = text.replace(/[$€£¥]/, "").replace(/\s+/g, "");
  if (text.startsWith("-")) {
    if (negative) return { ok: false, error: `"${input}" is not a valid amount` };
    negative = true;
    text = text.slice(1).replace(/^[$€£¥]/, "");
  }
  const match = /^(\d+|\d{1,3}(?:,\d{3})+)(?:\.(\d+))?$/.exec(text);
  if (!match) return { ok: false, error: `"${input}" is not a valid amount (use a format like 1,234.50)` };
  const whole = match[1]!.replaceAll(",", "");
  const fraction = match[2] ?? "";
  if (fraction.length > exponent && /[1-9]/.test(fraction.slice(exponent))) {
    return { ok: false, error: `"${input}" has more decimal places than ${currency} allows` };
  }
  const minor = BigInt(whole + fraction.slice(0, exponent).padEnd(exponent, "0"));
  if (minor > BigInt(Number.MAX_SAFE_INTEGER)) return { ok: false, error: "Amount is too large" };
  const value = Number(minor);
  return { ok: true, minor: negative && value !== 0 ? -value : value };
}

export function sumMinor(values: Iterable<number>): number {
  let total = 0;
  for (const value of values) {
    total += value;
    if (!Number.isSafeInteger(total)) throw new Error("Monetary total is not a safe integer");
  }
  return total;
}

/** "1234.50", with no symbol or grouping. For exports and form fields. */
export function toDecimalString(minor: number, currency: string): string {
  if (!Number.isSafeInteger(minor)) throw new Error("Monetary amount is not a safe integer");
  const exponent = exponentOf(currency);
  const digits = String(Math.abs(minor)).padStart(exponent + 1, "0");
  const sign = minor < 0 ? "-" : "";
  if (exponent === 0) return sign + digits;
  return `${sign}${digits.slice(0, -exponent)}.${digits.slice(-exponent)}`;
}

const SYMBOL: Record<string, string> = { USD: "$", EUR: "€", GBP: "£", JPY: "¥" };

export function formatMoney(minor: number, currency: string): string {
  const [whole = "0", fraction] = toDecimalString(Math.abs(minor), currency).split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const symbol = SYMBOL[currency] ?? `${currency} `;
  return `${minor < 0 ? "−" : ""}${symbol}${grouped}${fraction ? `.${fraction}` : ""}`;
}
