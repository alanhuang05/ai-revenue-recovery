export type ButtonTone = "primary" | "secondary" | "danger" | "positive" | "onDeep";
export function buttonClass(tone: ButtonTone = "primary", size: "sm" | "md" | "lg" = "md"): string {
  const tones = {
    primary: "border-brand bg-brand text-white hover:border-brand-hover hover:bg-brand-hover active:border-brand-pressed active:bg-brand-pressed",
    secondary: "border-control/60 bg-white text-ink hover:border-ink hover:bg-hover active:bg-tint",
    danger: "border-danger-line bg-white text-danger hover:border-danger hover:bg-danger-tint",
    positive: "border-positive bg-positive text-white hover:bg-[#13523a]",
    onDeep: "border-brand-bright bg-brand-bright text-deep hover:border-white hover:bg-white",
  };
  const sizes = { sm: "min-h-9 px-3 py-1 text-[13px]", md: "min-h-10 px-4 py-2 text-sm", lg: "min-h-12 px-5.5 py-2.5 text-[15px]" };
  return `inline-flex items-center justify-center gap-2 rounded-control border font-medium whitespace-nowrap transition-[background-color,border-color,color,transform] duration-150 active:translate-y-px ${sizes[size]} ${tones[tone]}`;
}
