export type Position = { lon: number; lat: number };
export type Point = { x: number; y: number };
export type Size = { w: number; h: number };
export type View = Position & { scale: number };
export type Motion = { from: Point; to: Point; factor: number };

// The relief and every vector layer share this extent and latitude stretch.
const east = 65,
  north = 53,
  south = 10,
  stretch = 1.19;
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(n, max));

export function projection(view: View, { w, h }: Size) {
  const { lon, lat, scale } = view;
  const sy = scale * stretch;
  const xy = (longitude: number, latitude: number): Point => ({
    x: w / 2 + (longitude - lon) * scale,
    y: h / 2 + (lat - latitude) * sy,
  });
  const position = ({ x, y }: Point): Position => ({
    lon: lon + (x - w / 2) / scale,
    lat: lat - (y - h / 2) / sy,
  });
  const { x: left, y: top } = xy(0, north);
  const image = { left, top, width: east * scale, height: (north - south) * sy };
  return { xy, position, image, scale, sy };
}

export type Projection = ReturnType<typeof projection>;

// Only the map window is visible. Allow a pixel of bleed for fractional CSS pixels.
function limitScale(scale: number, { w, h }: Size) {
  const cover = Math.max((w + 2) / east, (h + 2) / ((north - south) * stretch));
  return Math.max(cover, Math.min(620, scale));
}

export function constrain(view: View, size: Size): View {
  const scale = limitScale(view.scale, size);
  const dx = (size.w / 2 + 1) / scale;
  const dy = (size.h / 2 + 1) / (scale * stretch);
  return {
    lon: clamp(view.lon, dx, east - dx),
    lat: clamp(view.lat, south + dy, north - dy),
    scale,
  };
}

// Keep the ground under `from` at `to`, even when a pinch translates as it scales.
export function transform(view: View, size: Size, { from, to, factor }: Motion) {
  const scale = limitScale(view.scale * factor, size);
  const dx = (from.x - size.w / 2) / view.scale - (to.x - size.w / 2) / scale;
  const dy = (from.y - size.h / 2) / view.scale - (to.y - size.h / 2) / scale;
  return constrain({ lon: view.lon + dx, lat: view.lat - dy / stretch, scale }, size);
}

export function zoomAnchor(map: Projection, { w, h }: Size, active?: Position) {
  if (active) {
    const point = map.xy(active.lon, active.lat);
    if (point.x >= 0 && point.x <= w && point.y >= 0 && point.y <= h) return point;
  }
  return { x: w / 2, y: h / 2 };
}

export function fit(points: Position[], size: Size, studying: boolean, background?: string): View {
  const { w, h } = size;
  if (background === "origins")
    return constrain({ lon: 43, lat: 36, scale: Math.min(w / 15, h / 14) }, size);
  if (background === "united" || background === "divided")
    return constrain({ lon: 35.35, lat: 32, scale: Math.min(w / 5, h / 5.3) }, size);
  if (!points.length) return constrain({ lon: 38, lat: 34, scale: Math.min(w / 26, h / 15) }, size);

  const xs = points.map((p) => p.lon),
    ys = points.map((p) => p.lat);
  const west = Math.min(...xs),
    east = Math.max(...xs);
  const bottom = Math.min(...ys),
    top = Math.max(...ys);
  const close = studying && points.length > 1;
  // Leave the right column for the tools, and the upper centre for comparison.
  const leftPad = Math.max(30, w * 0.12);
  const rightPad = Math.max(w < 540 ? 84 : 96, leftPad);
  const topPad = Math.min(h * 0.36, Math.max(92, h * 0.17));
  const bottomPad = Math.min(h * 0.22, Math.max(50, h * 0.13));
  const scale = limitScale(
    Math.min(
      (w - leftPad - rightPad) / Math.max(east - west, close ? 0.67 : 1.5),
      (h - topPad - bottomPad) / (Math.max(top - bottom, close ? 0.65 : 1.4) * stretch),
      close ? 340 : 185,
    ),
    size,
  );
  return constrain(
    {
      lon: (west + east) / 2 + (rightPad - leftPad) / (2 * scale),
      lat: (top + bottom) / 2 + (topPad - bottomPad) / (2 * scale * stretch),
      scale,
    },
    size,
  );
}

export type Target = Size & {
  period: string;
  reset: number;
  focus: string;
  follow?: number;
  locked: boolean;
};

// A period change without a reset deliberately carries the camera across plates.
// Changes within a passage still need a new frame, e.g. story → whole chapter.
export function reconcile(
  view: View,
  before: Target | undefined,
  next: Target,
  frame: View,
  active?: Position,
) {
  const resized = before?.w !== next.w || before?.h !== next.h;
  const carry =
    before?.period !== next.period &&
    next.follow === undefined &&
    (next.locked || next.focus === "");
  const refit =
    !before?.w ||
    !before.h ||
    next.reset !== before.reset ||
    (resized && !next.locked) ||
    (!carry && next.focus !== before.focus);
  const camera = refit ? frame : constrain(view, next);
  if (!active || next.follow === undefined || (!refit && before?.follow === next.follow))
    return camera;
  const { x, y } = projection(camera, next).xy(active.lon, active.lat);
  if (x >= 28 && x <= next.w - 74 && y >= 84 && y <= next.h - 36) return camera;
  return constrain({ lon: active.lon, lat: active.lat, scale: camera.scale }, next);
}
