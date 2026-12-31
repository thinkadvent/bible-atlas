import type { Point, Size } from "./projection";

// All boxes are in map-window pixels, centred on (x, y).
export type Box = Point & Size;
type Stop = Point & { id: string; name: string; extra: string; title?: string };
type Caption = Point & { text: string; kind: string; angle: number };

function intersects(a: Box, b: Box) {
  return Math.abs(a.x - b.x) * 2 < a.w + b.w && Math.abs(a.y - b.y) * 2 < a.h + b.h;
}

// Gently separate dense stops around their actual locations, including two
// visits to the same site. Source coordinates and route vertices never move.
function spread(stops: Stop[], i: number, step: number) {
  const { x, y } = stops[i];
  return stops.reduce((offset, other, j) => {
    if (i === j || Math.abs(other.x - x) >= step) return offset;
    const gap = y - other.y;
    return offset + (Math.sign(gap || i - j) * Math.max(0, step - Math.abs(gap))) / 2;
  }, 0);
}

// Search the closest clear spot, favouring a short vertical leader.
function offsets(step: number) {
  const rows = [
    0,
    ...Array.from({ length: Math.ceil(step * 0.75) }, (_, n) => [(n + 1) * 4, -(n + 1) * 4]).flat(),
  ];
  const score = ({ x, y }: Point) => Math.abs(x) * 1.3 + Math.abs(y);
  return [0, -1, 1, -2, 2, -3, 3]
    .flatMap((col) => rows.map((y) => ({ x: col * step, y })))
    .sort((a, b) => score(a) - score(b));
}
const narrow = offsets(32),
  wide = offsets(37);
const compactFonts: Record<string, number> = {
  river: 14,
  sea: 16,
  country: 13,
  region: 20,
  land: 13,
  range: 13,
  desert: 13,
  delta: 13,
};
const regularFonts: Record<string, number> = {
  river: 14,
  sea: 26,
  country: 17,
  region: 20,
  land: 22,
  range: 16,
  desert: 16,
  delta: 16,
};

// One collision budget per render: controls → selected stop → other pins →
// other stop names → geographic captions → towns.
export function labelSpace({ w, h }: Size, blocked: Box[]) {
  const occupied = blocked.slice();
  const compact = w <= 540;
  function reserve(box: Box) {
    const { x, y } = box;
    if (
      x - box.w / 2 < 4 ||
      x + box.w / 2 > w - 4 ||
      y - box.h / 2 < 4 ||
      y + box.h / 2 > h - 4 ||
      occupied.some((other) => intersects(box, other))
    )
      return false;
    occupied.push(box);
    return true;
  }
  function markers(stops: Stop[], current: number, showNames: boolean) {
    const step = compact ? 32 : 37;
    const slots = stops.map((origin, i) => ({
      origin,
      i,
      dot: { x: origin.x, y: origin.y },
      visible: false,
      label: undefined as Point | undefined,
    }));
    const named = new Set<string>();
    function placeName(slot: (typeof slots)[number]) {
      const {
        origin: { id, name, extra },
        dot: { x, y },
        i,
      } = slot;
      if (!showNames || !slot.visible || named.has(id)) return;
      const font = (compact ? 14 : 18) + (i === current ? 2 : 0);
      const width = Math.max(name.length * font * 1.05, extra.length * (compact ? 11 : 13)) + 6;
      const height = font * 1.2 + 5 + (extra ? (compact ? 16 : 19) : 0);
      const gap = i === current ? 27 : 21;
      const dx = (width / 2 + gap) * (x > w * 0.75 || id === "bethel" || id === "egypt" ? -1 : 1);
      const dy = height / 2 + gap;
      const side = [
        { x: dx, y: 0 },
        { x: -dx, y: 0 },
      ];
      const vertical = [
        { x: 0, y: -dy },
        { x: 0, y: dy },
      ];
      const candidates = id === "haran" ? [...vertical, ...side] : [...side, ...vertical];
      for (const sign of [1, -1]) {
        candidates.push(...side.map((p) => ({ x: p.x, y: (sign * height) / 4 })));
        candidates.push(...side.map((p) => ({ x: p.x, y: (sign * height) / 2 })));
        candidates.push(...vertical.map((p) => ({ x: (sign * width) / 3, y: p.y })));
      }
      slot.label = candidates.find((offset) =>
        reserve({ x: x + offset.x, y: y + offset.y, w: width, h: height }),
      );
      if (slot.label) named.add(id);
    }
    const order = [...slots].sort((a, b) => Number(b.i === current) - Number(a.i === current));
    for (const slot of order) {
      const { x, y } = slot.origin;
      if (x < 0 || x > w || y < 0 || y > h) continue;
      const start = y + spread(stops, slot.i, step);
      for (const offset of compact ? narrow : wide) {
        const dot = { x: x + offset.x, y: start + offset.y };
        if (!reserve({ ...dot, w: step, h: step })) continue;
        slot.dot = dot;
        slot.visible = true;
        if (slot.i === current) placeName(slot);
        break;
      }
    }
    for (const slot of slots) placeName(slot);
    return slots;
  }

  function caption({ x, y, text, kind, angle }: Caption) {
    const font = (compact ? compactFonts : regularFonts)[kind];
    const letters = Array.from(text).reduce((sum, c) => sum + (c === " " ? 0.25 : 1), 0);
    const width = (letters + text.length * (kind === "sea" ? 0.35 : 0.25)) * font;
    const height = font * 1.25;
    const cos = Math.abs(Math.cos((angle * Math.PI) / 180));
    const sin = Math.abs(Math.sin((angle * Math.PI) / 180));
    return reserve({ x, y, w: width * cos + height * sin + 6, h: height * cos + width * sin + 6 });
  }
  function town({ x, y }: Point, text: string) {
    const width = text.length * (compact ? 12 : 15) + 22;
    return reserve({ x: x - 6 + width / 2, y, w: width, h: compact ? 28 : 32 });
  }
  return { markers, caption, town };
}
