export type ButtonTone = "primary" | "secondary" | "danger" | "positive";
export function buttonClass(tone: ButtonTone = "primary", size: "sm" | "md" = "md"): string {
  const tones = {
    primary: "border-navy bg-navy text-white hover:bg-navy-deep",
    secondary: "border-[#8a94a5] bg-white text-navy hover:bg-canvas",
    danger: "border-danger bg-white text-danger hover:bg-danger-tint",
    positive: "border-positive bg-positive text-white hover:bg-[#13523a]",
  };
  return `inline-flex items-center justify-center rounded-sm border font-medium ${size === "sm" ? "px-2.5 py-1 text-[13px]" : "px-4 py-2 text-sm"} ${tones[tone]}`;
}
