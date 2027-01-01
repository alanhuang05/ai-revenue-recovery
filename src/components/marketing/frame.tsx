import { Mark } from "../brand/logo";

/** The workspace's own look, used around every illustration so the page and the product match. */
export function Frame({ title, children, className = "" }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={`overflow-hidden rounded-[12px] border border-line bg-white shadow-frame ${className}`}>
      <div className="flex h-11 items-center gap-2.5 border-b border-line px-4 text-[13px]">
        <Mark className="size-4.5" />
        <span className="truncate font-medium">{title}</span>
        <span className="ml-auto shrink-0 rounded-[5px] bg-neutral-tint px-2 py-0.5 text-xs font-medium">Synthetic data</span>
      </div>
      {children}
    </div>
  );
}

/** Marks a phrase inside a quotation. The quotation itself is never altered. */
export function Marked({ text, phrase, tone = "teal", on = true, delay = 0 }: { text: string; phrase: string; tone?: "teal" | "amber"; on?: boolean; delay?: number }) {
  const at = text.indexOf(phrase);
  if (at < 0) return text;
  return (
    <>
      {text.slice(0, at)}
      <mark className={`rounded-[3px] bg-no-repeat px-0.5 text-inherit transition-[background-size] duration-500 [box-decoration-break:clone] ${tone === "teal" ? "bg-[linear-gradient(#b5e6ea,#b5e6ea)]" : "bg-[linear-gradient(#fbdda4,#fbdda4)]"}`}
        style={{ backgroundColor: "transparent", backgroundSize: on ? "100% 100%" : "0% 100%", transitionDelay: on ? `${delay}ms` : "0ms" }}>{phrase}</mark>
      {text.slice(at + phrase.length)}
    </>
  );
}
