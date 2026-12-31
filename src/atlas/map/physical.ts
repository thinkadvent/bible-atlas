import features from "../../../data/maps/physical.json" with { type: "json" };
import type { Layers } from "./geography";
import type { Point, Projection, Size } from "./projection";
import type { labelSpace } from "./labels";

// Paint the rivers over the textures. In the same order, give the relatively
// fixed landform labels first choice; river names can move along a channel.
const paintOrder = [...features].sort(
  (a, b) => Number(a.kind === "river") - Number(b.kind === "river"),
);

export function activeFeatures(layers: Pick<Layers, "河流" | "山脉" | "旷野">) {
  return paintOrder.filter(
    ({ kind }) =>
      (layers.河流 && (kind === "river" || kind === "delta")) ||
      (layers.山脉 && kind === "range") ||
      (layers.旷野 && kind === "desert"),
  );
}

// Use a fixed screen interval instead of the source vertex density. Never
// interpolate across a break (separate river branches, lakes, or gaps).
function alongLine(line: Point[], { w, h }: Size) {
  const step = 22;
  const samples: Point[] = [];
  let next = step / 2;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1],
      b = line[i];
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    while (next < length) {
      const x = a.x + (b.x - a.x) * (next / length);
      const y = a.y + (b.y - a.y) * (next / length);
      if (x >= 0 && x <= w && y >= 0 && y <= h) samples.push({ x, y });
      next += step;
    }
    next -= length;
  }
  return samples;
}

export function projectFeature(feature: (typeof features)[number], map: Projection, size: Size) {
  const { id, name, kind, label, angle } = feature;
  const lines = feature.lines.map((line) => line.map(([lon, lat]) => map.xy(lon, lat)));
  const anchor = map.xy(label[0], label[1]);
  const samples =
    kind === "river"
      ? lines.flatMap((line) => alongLine(line, size))
      : anchor.x >= 0 && anchor.x <= size.w && anchor.y >= 0 && anchor.y <= size.h
        ? [anchor]
        : [];
  return { id, name, kind, lines, samples, anchor, angle };
}

export type ProjectedFeature = ReturnType<typeof projectFeature>;

export function physicalCaption(feature: ProjectedFeature, space: ReturnType<typeof labelSpace>) {
  const { kind, name: text, angle, anchor, samples } = feature;
  if (!samples.length) return;
  const primary = { ...anchor, text, angle, kind };
  if (kind !== "river") {
    const shift = 9 + text.length * 7;
    const placements = [
      [0, 0],
      [0, -27],
      [0, 27],
      [-shift, 0],
      [shift, 0],
      [-24, -23],
      [24, -23],
      [-24, 23],
      [24, 23],
      [-shift, 34],
      [shift, 34],
      [-shift, -34],
      [shift, -34],
    ];
    for (const [dx, dy] of placements) {
      const candidate = { ...primary, x: anchor.x + dx, y: anchor.y + dy };
      if (space.caption(candidate)) return candidate;
    }
    return;
  }
  // At high zoom a fixed anchor may be far from the water. Prefer the nearest
  // visible part, then try a horizontal label in tight spaces.
  const distance = (p: Point) => Math.hypot(p.x - anchor.x, p.y - anchor.y);
  const nearest = [...samples].sort((a, b) => distance(a) - distance(b));
  for (const rotation of [angle, 0]) {
    const label = { ...primary, angle: rotation };
    if (distance(nearest[0]) <= 36 && space.caption(label)) return label;
    const radians = (rotation * Math.PI) / 180;
    for (const sample of nearest) {
      for (const side of [18, -18]) {
        const x = sample.x - side * Math.sin(radians);
        const y = sample.y + side * Math.cos(radians);
        const candidate = { ...label, x, y };
        if (space.caption(candidate)) return candidate;
      }
    }
  }
}
