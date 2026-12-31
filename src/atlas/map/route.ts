import bends from "../../../data/maps/routes.json" with { type: "json" };
import type { Place } from "../data";
import type { Point, Projection } from "./projection";

// Only recorded journey stops have legs. The optional bends illustrate a
// corridor for fitting and drawing, never additional visits or story markers.
const corridors: Record<string, number[][]> = bends;
export function legs(stops: Place[]) {
  return stops.slice(1).map((end, i) => {
    const start = stops[i];
    const via = corridors[`${start.id}:${end.id}`] ?? [];
    return [start, ...via.map(([lon, lat]) => ({ lon, lat })), end];
  });
}

const control = (at: Point, a: Point, b: Point) =>
  `${at.x + (b.x - a.x) / 6},${at.y + (b.y - a.y) / 6}`;

export function routePath(leg: ReturnType<typeof legs>[number], xy: Projection["xy"]) {
  const line = leg.map(({ lon, lat }) => xy(lon, lat));
  let d = `M${line[0].x},${line[0].y}`;
  let arrow: string | undefined;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1],
      b = line[i];
    const c1 = control(a, line[i - 2] ?? a, b);
    const c2 = control(b, line[i + 1] ?? b, a);
    d += ` C${c1} ${c2} ${b.x},${b.y}`;
    const dx = b.x - a.x,
      dy = b.y - a.y;
    if (i === Math.floor(line.length / 2) && Math.hypot(dx, dy) > 44)
      arrow = `translate(${b.x - dx * 0.48},${b.y - dy * 0.48}) rotate(${(Math.atan2(dy, dx) * 180) / Math.PI})`;
  }
  return { d, arrow };
}
