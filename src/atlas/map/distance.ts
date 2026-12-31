import type { Position } from "./projection";

export type MeasurePoint = Position & { name?: string };
export type Measurement = [] | [MeasurePoint] | [MeasurePoint, MeasurePoint];

export function addPoint(points: Measurement, next: MeasurePoint): Measurement {
  return points.length === 1 ? [points[0], next] : [next];
}

// Mean earth radius, consistent with the place directory's nearby-site estimates.
export function distanceKm(a: Position, b: Position) {
  const rad = Math.PI / 180;
  const hav =
    Math.sin(((a.lat - b.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((a.lon - b.lon) * rad) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(hav)));
}

export function distanceText(a: Position, b: Position) {
  const km = distanceKm(a, b);
  if (!km) return "0 公里";
  return km < 1 ? "不足 1 公里" : `约 ${Math.round(km)} 公里`;
}
