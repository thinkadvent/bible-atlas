import original from "../../data/atlas.json" with { type: "json" };
import guides from "../../data/book-guides.json" with { type: "json" };
import glossary from "../../data/glossary.json" with { type: "json" };
import curated from "../../data/kinship/curated.json" with { type: "json" };
import identities from "../../data/kinship/identities.json" with { type: "json" };
import lessons from "../../data/lessons.json" with { type: "json" };
import regions from "../../data/maps/regions.json" with { type: "json" };
import routes from "../../data/maps/routes.json" with { type: "json" };
import modern from "../../data/modern.json" with { type: "json" };
import objects from "../../data/objects.json" with { type: "json" };
import notes from "../../data/place-notes.json" with { type: "json" };
import topics from "../../data/topics.json" with { type: "json" };
import world from "../../data/world.json" with { type: "json" };
import voyage from "../../godot/.source/bounds.json" with { type: "json" };
import { passages } from "../atlas/references.ts";

export type Atlas = typeof original;
export type Issue = { severity: "error" | "warning"; path: string; message: string };
type Report = (path: string, message: string) => void;
type Table = Exclude<keyof Atlas, "version">;

// Check the JSON shape before traversing relationships. Never read an accessor,
// coerce an object to text, or invoke methods provided by an imported record.
export type Shape<T> = T extends string ? "text" | "blank" : T extends null ? "nullable" : T extends number ? "number"
  : T extends (infer U)[] ? [Shape<U>] : { [K in keyof T]: Shape<T[K]> };
const schema: Shape<Atlas> = {
  version: "number",
  periods: [{ id: "text", name: "text", date: "text", summary: "text" }],
  people: [{
    id: "text", name: "text", summary: "text", identity: "text", aliases: ["text"], aliasRef: "blank",
  }],
  places: [{
    id: "text", name: "text", lon: "number", lat: "number", certainty: "text", source: "text",
  }],
  stories: [{
    id: "text", title: "text", summary: "text", ref: "text", period: "text",
    people: ["text"], places: ["text"],
  }],
  journeys: [{
    id: "text", title: "text", period: "text", person: "text", summary: "text", note: "text",
    stops: [{ place: "text", story: "text" }],
  }],
};

type Field = "text" | "blank" | "nullable" | "number" | [Field] | { [key: string]: Field };
// Blank form fields and unfinished numeric edits are errors, but still safe to
// traverse. In particular a new story needs its ID checked before it has a title.
export function checkShape(value: unknown, field: Field, path: string, error: Report): boolean {
  if (field === "nullable" && value === null) return true;
  if (field === "text" || field === "blank" || field === "nullable") {
    if (typeof value !== "string" || (field !== "blank" && !value.trim()))
      error(path, field === "nullable" ? "请填写 ID 或明确标为 null。" :
        field === "blank" ? "请填写文本，允许空字符串。" : "请填写非空文本。");
    return typeof value === "string";
  }
  if (field === "number") {
    if (!Number.isFinite(value)) error(path, "请填写有限数值，不能用字符串代替。");
    return typeof value === "number";
  }
  let valid = true;
  if (Array.isArray(field)) {
    if (!Array.isArray(value) || Object.getPrototypeOf(value) !== Array.prototype) {
      error(path, "应为数组。");
      return false;
    }
    if (Reflect.ownKeys(value).length !== value.length + 1) {
      error(path, "应为连续数组，不能有空位或额外属性。");
      return false;
    }
    if (!value.length && !path.includes("[")) {
      error(path, "资料表不能为空。");
      return false;
    }
    for (let i = 0; i < value.length; i++) {
      const item = Object.getOwnPropertyDescriptor(value, i)?.value;
      if (!checkShape(item, field[0], `${path}[${i}]`, error)) valid = false;
    }
  } else {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      error(path, "应为资料对象。");
      return false;
    }
    for (const key of Object.keys(value)) {
      if (!Object.hasOwn(field, key)) {
        const child = /^[a-zA-Z]\w{0,50}$/.test(key) ? (path === "$" ? key : `${path}.${key}`) : path;
        error(child, "源图集未定义此字段，请检查文件版本。");
        valid = false;
      }
    }
    for (const [key, shape] of Object.entries(field)) {
      const child = path === "$" ? key : `${path}.${key}`;
      if (!checkShape(Object.getOwnPropertyDescriptor(value, key)?.value, shape, child, error))
        valid = false;
    }
  }
  return valid;
}

const familyOnly = new Set(curated.extra.map((p) => p.id));
const profileIds = Object.keys(identities).filter((id) => !familyOnly.has(id));
const voyageStops = ["troas", "samothrace", "neapolis", "philippi"];

// Bound the work of the shared passage parser on untrusted free text.
export function parseRef(ref: string) {
  return ref.length <= 1024 ? passages(ref) : [];
}

export function checks(error: Report) {
  // Tables may be reordered. Compare sets, not row numbers or display names.
  function index(table: string, rows: { id: string }[]) {
    const ids = new Map<string, number>();
    rows.forEach(({ id }, i) => {
      const path = `${table}[${i}].id`;
      if (id.trim() && (!/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(id) || id === "constructor"))
        error(path, "ID 须以小写字母开头，只用小写字母、数字及单个连接号，不用保留名。");
      if (ids.has(id)) error(path, `与 ${table}[${ids.get(id)}].id 重复。`);
      else ids.set(id, i);
    });
    return ids;
  }
  function unique(values: string[], path: string, name?: string) {
    const seen = new Set(name ? [name.trim()] : []);
    values.forEach((value, i) => {
      if (seen.has(value.trim())) error(`${path}[${i}]`, "此项重复。");
      seen.add(value.trim());
    });
  }
  function ranges(ref: string, path: string) {
    const parsed = parseRef(ref);
    if (!parsed.length)
      error(path, "出处无法解析。请核对书卷、章号、节段顺序和长度（最多 1024 字符），如「创世记 12:1–3；13:1」。");
    return parsed;
  }
  return { index, unique, ranges };
}

// A search hit is not enough: no segment may extend past a citation or span a gap.
export function checkObjectStory(
  row: { period: string; place: string | null }, story: Atlas["stories"][number],
  refs: ReturnType<typeof passages>, citations: ReturnType<typeof passages>, error: Report,
) {
  if (row.period !== story.period) error("period", "记载与故事的时期不一致。");
  if (row.place !== null && !story.places.includes(row.place)) error("place", "记载地点不在故事的关联地点中。");
  if (!refs.every((r) => citations.some((s) =>
    s.book === r.book && s.chapter === r.chapter && s.from <= r.from && r.to <= s.to)))
    error("ref", "故事出处须完整覆盖记载的每一段经节。");
}

type ObjectAudit = (input: unknown, atlas: Atlas) => Issue[];

function inspect(atlas: Atlas, error: Report, warn: Report, auditObjects?: ObjectAudit) {
  if (atlas.version !== 1) error("version", "只支持源图集版本 1。");
  const { index, unique, ranges } = checks(error);
  const ids = {
    periods: index("periods", atlas.periods), people: index("people", atlas.people),
    places: index("places", atlas.places), stories: index("stories", atlas.stories),
    journeys: index("journeys", atlas.journeys),
  };
  function link(table: Table, id: string, path: string) {
    const i = ids[table].get(id);
    if (id.trim() && i === undefined) error(path, `在 ${table} 中找不到该 ID。`);
    return i;
  }
  function requireIds(table: Table, required: Iterable<string>, source: string, exact = false) {
    const expected = new Set(required);
    const missing = [...expected].filter((id) => !ids[table].has(id));
    if (missing.length)
      error(table, `${source}依赖的 ID 缺失或被改名：${missing.join("、")}。`);
    if (exact) {
      for (const [id, i] of ids[table])
        if (!expected.has(id)) error(`${table}[${i}].id`, `${source}没有对应记录。`);
    }
  }
  requireIds("people", profileIds, "家谱身份表", true);
  requireIds("places", Object.keys(modern), "古今地名表", true);
  requireIds("places", Object.keys(notes), "地点说明", true);
  requireIds("periods", Object.keys(world), "世界史", true);
  requireIds("periods", lessons.map((l) => l.id), "导览课程", true);
  requireIds("periods", regions.map((r) => r.period), "历史区域", true);
  requireIds("periods", glossary.flatMap((g) => g.periods), "词典");
  requireIds("stories", glossary.map((g) => g.story), "词典");
  requireIds("stories", topics.flatMap((t) => t.stories), "专题");
  requireIds("journeys", ["abraham", "paul-2"], "默认旅程和游戏");
  // Bookmarks can also point to records not referenced by any other table.
  const stories = new Map(original.stories.map((s) => [s.id, s]));
  const journeys = new Map(original.journeys.map((j) => [j.id, j]));
  for (const table of ["stories", "journeys"] as const) {
    const previous = table === "stories" ? stories : journeys;
    const missing = [...previous.keys()].filter((id) => !ids[table].has(id));
    if (!missing.length) continue;
    const added = [...ids[table]].filter(([id]) => !previous.has(id));
    const path = missing.length === 1 && added.length === 1 ? `${table}[${added[0][1]}].id` : table;
    error(path, `原图集书签依赖的 ID 缺失或被改名：${missing.join("、")}。`);
  }

  atlas.people.forEach(({ name, aliases, aliasRef }, i) => {
    const path = `people[${i}]`;
    unique(aliases, `${path}.aliases`, name);
    if (aliases.length || aliasRef) ranges(aliasRef, `${path}.aliasRef`);
    if (!aliases.length && aliasRef) warn(`${path}.aliasRef`, "没有别名，请复核是否还需保留这条依据。");
  });
  const places = new Map(original.places.map((p) => [p.id, p]));
  atlas.places.forEach(({ id, lon, lat, certainty, source }, i) => {
    const path = `places[${i}]`;
    const { west, east, north, south } = voyageStops.includes(id) ? voyage
      : { west: 0, east: 65, north: 53, south: 10 };
    if (lon < west || lon > east) error(`${path}.lon`, `经度超出底图范围 ${west}–${east}°E。`);
    if (lat < south || lat > north) error(`${path}.lat`, `纬度超出底图范围 ${south}–${north}°N。`);
    if (!["较确定", "传统", "推测"].includes(certainty))
      error(`${path}.certainty`, "定位可信度应为「较确定」「传统」或「推测」。");
    if (!/^https:\/\/www\.openbible\.info\/geo\/ancient\/[a-z0-9]+\/[a-z0-9-]+$/.test(source))
      error(`${path}.source`, "请填写 OpenBible.info 的 HTTPS 古地名条目地址。");
    const previous = places.get(id);
    if (previous && (previous.lon !== lon || previous.lat !== lat ||
      previous.source !== source || previous.certainty !== certainty))
      warn(`${path}.source`, "地点依据或定位有变，请核对候选址、坐标与可信度。");
  });

  const used = { people: new Set<string>(), places: new Set<string>(), periods: new Set<string>() };
  const citations = atlas.stories.map((story, i) => {
    const path = `stories[${i}]`;
    if (ids.journeys.has(story.id)) error(`${path}.id`, "故事与旅程共用书签，ID 不能相同。");
    link("periods", story.period, `${path}.period`);
    used.periods.add(story.period);
    for (const key of ["people", "places"] as const) {
      unique(story[key], `${path}.${key}`);
      story[key].forEach((id, n) => {
        link(key, id, `${path}.${key}[${n}]`);
        used[key].add(id);
      });
    }
    const parsed = story.ref.trim() ? ranges(story.ref, `${path}.ref`) : [];
    const previous = stories.get(story.id);
    if (parsed.length && previous?.ref !== story.ref)
      warn(`${path}.ref`, "新增或修改了出处，请人工核对节号、上下文与摘要是否相符。");
    return parsed;
  });
  for (const key of ["people", "places", "periods"] as const) {
    for (const [id, i] of ids[key])
      if (!used[key].has(id)) error(`${key}[${i}]`, "没有故事关联此条目，请检查是否误删关联。");
  }

  function samePeriod(story: string, period: string, source: string) {
    const i = ids.stories.get(story);
    if (i === undefined) error("stories", `${source}引用的故事缺失：${story}。`);
    else if (atlas.stories[i].period !== period)
      error(`stories[${i}].period`, `${source}要求这则故事属于 ${period} 时期。`);
  }
  for (const { id, steps } of lessons)
    for (const step of steps) samePeriod(step.story, id, "导览课程");
  for (const [period, { events }] of Object.entries(world))
    for (const event of events) samePeriod(event.story, period, "世界史");
  for (const [book, { story }] of Object.entries(guides)) {
    const i = ids.stories.get(story);
    if (i === undefined) error("stories", `书卷导读引用的故事缺失：${story}。`);
    else if (citations[i].length && !citations[i].some((range) => range.book === book))
      error(`stories[${i}].ref`, `书卷导读要求这则故事引用本卷（${book}）。`);
  }

  // The CLI can check the source table. In a five-table draft point at the
  // editable side of the same relationship, even after stories are reordered.
  if (auditObjects) {
    for (const issue of auditObjects(objects, atlas))
      error(`data/objects.json:${issue.path}`, issue.message);
  } else {
    objects.rows.forEach((row, n) => {
      if (row.story === null) return;
      const i = ids.stories.get(row.story);
      if (i === undefined) return error("stories", `建筑与器物第 ${n + 1} 条记载关联的故事缺失。`);
      checkObjectStory(row, atlas.stories[i], parseRef(row.ref), citations[i], (key, message) => {
        error(`stories[${i}].${key === "place" ? "places" : key}`, `建筑与器物第 ${n + 1} 条：${message}`);
      });
    });
  }

  const legs = new Set<string>();
  atlas.journeys.forEach(({ id, period, person, stops }, i) => {
    const path = `journeys[${i}]`;
    link("periods", period, `${path}.period`);
    link("people", person, `${path}.person`);
    if (stops.length < 2) error(`${path}.stops`, "旅程至少需要两站。");
    const seen = new Set<string>();
    stops.forEach(({ place, story }, n) => {
      const stop = `${path}.stops[${n}]`;
      if (n) legs.add(`${stops[n - 1].place}:${place}`);
      link("places", place, `${stop}.place`);
      if (seen.has(story)) error(`${stop}.story`, "同一旅程每站需独立故事；回访可以重复地点。");
      seen.add(story);
      const s = link("stories", story, `${stop}.story`);
      if (s === undefined) return;
      const entry = atlas.stories[s];
      if (entry.period !== period) error(`${stop}.story`, "本站故事与旅程时期不符。");
      if (!entry.people.includes(person)) error(`${stop}.story`, "本站故事没有关联旅程主角。");
      if (!entry.places.includes(place)) error(`${stop}.place`, "本站地点不在对应故事的关联地点中。");
    });
    if (id === "paul-2") {
      const start = stops.findIndex((s) => s.place === voyageStops[0]);
      if (start < 0 || voyageStops.some((place, n) => stops[start + n]?.place !== place))
        error(`${path}.stops`, "游戏要求特罗亚、撒摩特喇、尼亚波利、腓立比连续且顺序不变。");
    }
    const previous = journeys.get(id)?.stops;
    if (!previous || previous.length !== stops.length ||
      stops.some((s, n) => previous[n].place !== s.place || previous[n].story !== s.story))
      warn(`${path}.stops`, "站次有变，请复核实际到访依据、先后和既有阅读进度。");
  });
  for (const route of Object.keys(routes)) {
    if (legs.has(route)) continue;
    const trip = original.journeys.find(({ stops }) =>
      stops.some((stop, i) => i && `${stops[i - 1].place}:${stop.place}` === route));
    const index = trip && ids.journeys.get(trip.id);
    error(index === undefined ? "journeys" : `journeys[${index}].stops`,
      `路线图层 ${route} 已无对应的相邻站次。`);
  }
}

/** Accept a parsed JSON value. Only errors block export; no input is modified. */
export function audit(input: unknown, auditObjects?: ObjectAudit): Issue[] {
  const issues: Issue[] = [];
  const error: Report = (path, message) => issues.push({ severity: "error", path, message });
  const warn: Report = (path, message) => issues.push({ severity: "warning", path, message });
  try {
    if (checkShape(input, schema, "$", error)) inspect(input as Atlas, error, warn, auditObjects);
  } catch {
    error("$", "资料无法安全读取，请使用源图集 JSON 文件。");
  }
  return issues;
}
