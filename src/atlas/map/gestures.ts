import {
  useEffect,
  useEffectEvent,
  useState,
  type MouseEvent,
  type PointerEvent,
  type RefObject,
} from "react";
import type { Motion, Point } from "./projection";

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const midpoint = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

// An incremental gesture has no stale pinch origin. Removing either finger leaves
// the other at its last measured position, ready for the next pan.
export function createGesture() {
  const contacts = new Map<number, Point>();
  let dragging = false;
  return {
    start(id: number, point: Point) {
      dragging = contacts.size > 0;
      contacts.set(id, point);
    },
    move(id: number, point: Point): Motion | undefined {
      const previous = contacts.get(id);
      if (!previous || (!dragging && distance(previous, point) < 4)) return;
      dragging = true;
      contacts.set(id, point);
      if (contacts.size === 1) return { from: previous, to: point, factor: 1 };
      const [a, b] = contacts.keys();
      if (id !== a && id !== b) return;
      const other = contacts.get(id === a ? b : a)!;
      return {
        from: midpoint(previous, other),
        to: midpoint(point, other),
        factor: Math.max(1, distance(point, other)) / Math.max(1, distance(previous, other)),
      };
    },
    end(id: number) {
      contacts.delete(id);
    },
    tracks(id: number) {
      return contacts.has(id);
    },
    get dragging() {
      return dragging;
    },
  };
}

function local(element: HTMLElement, event: { clientX: number; clientY: number }) {
  const rect = element.getBoundingClientRect();
  return { x: event.clientX - rect.left, y: event.clientY - rect.top };
}

export function useGestures(
  box: RefObject<HTMLDivElement | null>,
  apply: (motion: Motion) => void,
  measure?: (point: Point) => void,
) {
  const [gesture] = useState(createGesture);
  const wheel = useEffectEvent((event: WheelEvent) => {
    event.preventDefault();
    const point = local(box.current!, event);
    const delta = event.deltaY * (event.deltaMode === 1 ? 16 : 1);
    apply({
      from: point,
      to: point,
      factor: Math.exp(-Math.min(150, Math.max(-150, delta)) * 0.002),
    });
  });
  useEffect(() => {
    const element = box.current!;
    const handle = (event: WheelEvent) => wheel(event);
    element.addEventListener("wheel", handle, { passive: false });
    return () => element.removeEventListener("wheel", handle);
  }, [box]);
  const end = (e: PointerEvent) => gesture.end(e.pointerId);
  return {
    onPointerDown(e: PointerEvent<HTMLDivElement>) {
      if (e.button !== 0) return;
      gesture.start(e.pointerId, local(e.currentTarget, e));
      // Preserve a tap on a marker. Transfer capture to the map only on drag.
      const button = (e.target as Element).closest("button");
      (button ?? e.currentTarget).setPointerCapture(e.pointerId);
    },
    onPointerMove(e: PointerEvent<HTMLDivElement>) {
      if (!gesture.tracks(e.pointerId)) return;
      const motion = gesture.move(e.pointerId, local(e.currentTarget, e));
      if (!motion) return;
      if (!e.currentTarget.hasPointerCapture(e.pointerId))
        e.currentTarget.setPointerCapture(e.pointerId);
      apply(motion);
    },
    onPointerUp: end,
    onPointerCancel: end,
    onLostPointerCapture(e: PointerEvent<HTMLDivElement>) {
      if (!e.currentTarget.hasPointerCapture(e.pointerId)) end(e);
    },
    onClickCapture(e: MouseEvent) {
      if (gesture.dragging && e.detail > 0) e.stopPropagation();
    },
    onClick(e: MouseEvent<HTMLDivElement>) {
      // Buttons use the site's original coordinates, not its displaced label.
      if (measure && !(e.target as Element).closest("button")) measure(local(e.currentTarget, e));
    },
    onDoubleClick(e: MouseEvent<HTMLDivElement>) {
      if (measure || gesture.dragging || (e.target as Element).closest("button")) return;
      const point = local(e.currentTarget, e);
      apply({ from: point, to: point, factor: 1.6 });
    },
  };
}
