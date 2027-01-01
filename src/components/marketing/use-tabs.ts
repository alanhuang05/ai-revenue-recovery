import { useId, useRef, useState } from "react";

/** Selection and arrow-key movement for a set of tabs. */
export function useTabs(count: number) {
  const [selected, setSelected] = useState(0);
  const id = useId();
  const nodes = useRef<(HTMLButtonElement | null)[]>([]);
  const tab = (index: number) => ({
    role: "tab" as const, type: "button" as const, id: `${id}-tab-${index}`, "aria-controls": `${id}-panel`, "aria-selected": selected === index, tabIndex: selected === index ? 0 : -1,
    ref: (node: HTMLButtonElement | null) => { nodes.current[index] = node; },
    onClick: () => setSelected(index),
    onKeyDown: (event: React.KeyboardEvent) => {
      const to = { ArrowRight: index + 1, ArrowDown: index + 1, ArrowLeft: index - 1, ArrowUp: index - 1, Home: 0, End: count - 1 }[event.key];
      if (to === undefined) return;
      event.preventDefault();
      const next = (to + count) % count;
      setSelected(next);
      nodes.current[next]?.focus();
    },
  });
  return { selected, tab, panel: { role: "tabpanel" as const, id: `${id}-panel`, "aria-labelledby": `${id}-tab-${selected}`, tabIndex: 0 } };
}
