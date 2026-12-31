import territories from "../../../data/maps/regions.json";
import borders from "../../../data/maps/modern-borders.json";
import { modern } from "../compare";
import { places, stories, type Place } from "../data";
import type { Projection } from "./projection";

export const defaultLayers = {
  人物路线: true,
  地名标注: true,
  历史疆域: true,
  现代边界: true,
  河流: false,
  山脉: false,
  旷野: false,
};
export type Layers = typeof defaultLayers;

export const borderPaths = borders.lines.map(({ disputed, points }) => ({
  disputed,
  path: "M" + points.map(([lon, lat]) => `${lon},${-lat}`).join(" "),
}));

// Cartographic captions are independent of searchable event locations.
const geography: [string, number, number, number, string][] = [
  ["地 中 海", 30.5, 34.1, -9, "sea"],
  ["红 海", 36.8, 23.9, 58, "sea"],
  ["波 斯 湾", 51, 26.7, 28, "sea"],
  ["黑 海", 34.8, 43.1, 0, "sea"],
  ["爱 琴 海", 25.2, 37.4, 0, "sea"],
  ["尼罗河", 31.9, 27.9, 78, "river"],
  ["幼发拉底河", 41.7, 34.05, 29, "river"],
  ["底格里斯河", 44.85, 35.05, 51, "river"],
  ["死海", 35.9, 31.32, 0, "river"],
  ["加利利海", 36.1, 32.89, 0, "river"],
  ["约旦河", 35.69, 32.24, 76, "river"],
  ["亚 拉 伯 旷 野", 41.45, 30.3, -7, "land"],
  ["埃 及", 29.4, 28.25, 0, "land"],
  ["小 亚 细 亚", 32.5, 38.55, 0, "land"],
  ["西 奈 半 岛", 33.65, 29.4, 0, "land"],
  ["米 底", 48.65, 35.32, -15, "land"],
  ["迦 南", 34.65, 32.85, -68, "land"],
  ["米 所 波 大 米", 41.55, 35.75, 26, "land"],
  ["叙 利 亚 旷 野", 39, 32.75, -8, "land"],
  ["巴 比 伦 尼 亚", 45, 31.45, 23, "land"],
];
const landmarks = new Set([
  "jerusalem",
  "babylon",
  "nineveh",
  "damascus",
  "jericho",
  "gaza",
  "susa",
  "memphis",
  "hebron",
]);
const smallFeatures = new Set([
  "约旦河西岸",
  "以色列",
  "加沙地带",
  "黎巴嫩",
  "马耳他",
  "约旦河",
  "死海",
  "加利利海",
]);

export function periodPlate(period: string, studying: boolean) {
  const ids = new Set(stories.filter((s) => s.period === period).flatMap((s) => s.places));
  const regions = territories.filter((r) => r.period === period);
  const labels = regions.map(({ name, label }) => {
    // Keep Samaria and Shechem legible between the two capital captions.
    const [lon, lat] = studying && name === "北国以色列" ? [35.28, 32.59] : label;
    return { name, lon, lat };
  });
  const studyBounds =
    studying && period === "divided"
      ? labels.filter((item) => ["北国以色列", "南国犹大"].includes(item.name))
      : [];
  return { ids, regions, labels, studyBounds, fallback: places.filter((p) => ids.has(p.id)) };
}

export type Plate = ReturnType<typeof periodPlate>;

export function captions(plate: Plate, map: Projection, compare: boolean, history: boolean) {
  const { scale, xy } = map;
  const names = geography
    .filter(
      ([text, , , , kind]) =>
        !(compare && kind === "land") &&
        !(scale < 32 && kind === "river") &&
        !(scale < 100 && smallFeatures.has(text)) &&
        !(history && plate.regions.some((r) => r.name === text.replaceAll(" ", ""))),
    )
    .map(([text, lon, lat, angle, kind]) => ({ text, ...xy(lon, lat), angle, kind }));
  const bordersOrRegions = compare
    ? borders.labels
        .filter(([text]) => scale >= 100 || !smallFeatures.has(String(text)))
        .map(([text, lon, lat]) => ({
          text: String(text),
          ...xy(Number(lon), Number(lat)),
          kind: "country",
          angle: 0,
        }))
    : history
      ? plate.labels.map(({ name, lon, lat }) => ({
          text: name,
          ...xy(lon, lat),
          kind: "region",
          angle: 0,
        }))
      : [];
  return [...bordersOrRegions, ...names];
}

function modernName(id: string) {
  const today = modern[id];
  return (today.kind === "存疑" ? "或为" : "") + today.name;
}

export function stopName(p: Place, compare: boolean) {
  const today = modern[p.id];
  return {
    id: p.id,
    name: p.name,
    extra: compare ? (p.name === today.name ? today.region : modernName(p.id)) : "",
    title: compare ? `${p.name} · ${today.name}（${today.region}，${today.kind}）` : undefined,
  };
}

export function towns(plate: Plate, map: Projection, compare: boolean, marked: Place[]) {
  const ids = new Set(marked.map((p) => p.id));
  return places
    .filter((p) => !ids.has(p.id) && (plate.ids.has(p.id) || map.scale > 80 || landmarks.has(p.id)))
    .map((p) => ({
      id: p.id,
      ...map.xy(p.lon, p.lat),
      name: compare ? modernName(p.id) : p.name,
      title: compare ? `古称 ${p.name} · ${modern[p.id].kind}` : undefined,
    }));
}
