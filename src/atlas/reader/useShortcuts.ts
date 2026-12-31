import { useEffect, useEffectEvent } from "react";
import type { Reader } from "./useReader";
import type { Library } from "../library/useLibrary";

export function useShortcuts(view: Reader, library: Library) {
  const handle = useEffectEvent((event: KeyboardEvent) => {
    if (
      library.page ||
      event.defaultPrevented ||
      event.isComposing ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      event.shiftKey
    )
      return;
    if (
      event.target instanceof HTMLElement &&
      (event.target.isContentEditable ||
        event.target.closest("input, select, textarea, [role=dialog]"))
    )
      return;

    if (event.key === "/") {
      event.preventDefault();
      return library.open("搜索");
    }
    const { reader } = view;
    if (event.key === "Escape") {
      if (view.hidden) return view.setHidden(false);
      return reader ? view.leaveStudy() : view.overview();
    }
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    const direction = event.key === "ArrowRight" ? 1 : -1;
    const next = (reader?.step ?? view.current) + direction;
    const last = reader?.lesson.steps.length ?? view.rows.length - 1;
    if (next < 0 || next > last) return;
    event.preventDefault();
    if (reader) view.begin(reader.lesson, next);
    else view.select(next);
  });
  useEffect(() => {
    const listener = (e: KeyboardEvent) => handle(e);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);
}
