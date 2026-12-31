import { useLayoutEffect, useRef, useState } from "react";
import type { Box } from "./labels";
import type { Size } from "./projection";

const overlays = ".compare-tools,.compass,.map-tools,.unfold,.map-note,.scale,.measure-bar";

// Measure the actual footprint of floating controls, including a folded panel
// and any breakpoint changes. The reader is outside the map's coordinate space.
export function useViewport(
  expanded: boolean,
  compare: boolean,
  measuring: boolean,
  note?: string,
) {
  const box = useRef<HTMLDivElement>(null);
  const [viewport, setViewport] = useState<Size & { blocked: Box[] }>({
    w: 0,
    h: 0,
    blocked: [],
  });
  useLayoutEffect(() => {
    const element = box.current!;
    const tools = Array.from(element.parentElement!.querySelectorAll(overlays));
    function measure() {
      const frame = element.getBoundingClientRect();
      const blocked = tools
        .map((tool) => tool.getBoundingClientRect())
        .filter((r) => r.width && r.height)
        .map((r) => ({
          x: r.left - frame.left + r.width / 2,
          y: r.top - frame.top + r.height / 2,
          w: r.width + 12,
          h: r.height + 12,
        }));
      setViewport({ w: frame.width, h: frame.height, blocked });
    }
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    tools.forEach((tool) => observer.observe(tool));
    measure();
    return () => observer.disconnect();
  }, [expanded, compare, measuring, note]);
  return { box, viewport };
}
