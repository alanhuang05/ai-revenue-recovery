export const DATE_FORMATS = ["iso", "mdy", "dmy"] as const;
export type DateFormat = (typeof DATE_FORMATS)[number];

export function isIsoDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** Converts to YYYY-MM-DD using an explicit format. Day/month order is never guessed. */
export function parseDate(input: string, format: DateFormat): string | null {
  const text = input.trim();
  let iso: string;
  if (format === "iso") {
    iso = text.slice(0, 10);
    if (text.length > 10 && !/^[T ]/.test(text.slice(10))) return null;
  } else {
    const match = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(text);
    if (!match) return null;
    const [, a = "", b = "", year = ""] = match;
    const [month, day] = format === "mdy" ? [a, b] : [b, a];
    iso = `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  }
  return isIsoDate(iso) ? iso : null;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "Not stated";
  const [year, month, day] = iso.slice(0, 10).split("-");
  return `${Number(day)} ${MONTHS[Number(month) - 1]} ${year}`;
}

/** Shows a stored UTC timestamp as a date and time on the operator's machine. */
export function formatTimestamp(timestamp: string, withTime = false): string {
  const at = new Date(timestamp);
  const two = (n: number) => String(n).padStart(2, "0");
  const day = `${at.getDate()} ${MONTHS[at.getMonth()]} ${at.getFullYear()}`;
  return withTime ? `${day}, ${two(at.getHours())}:${two(at.getMinutes())}` : day;
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}
