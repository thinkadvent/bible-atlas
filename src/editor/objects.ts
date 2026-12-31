import type source from "../../data/objects.json";
import {
  checkObjectStory, checks, checkShape, parseRef, type Atlas, type Issue, type Shape,
} from "./validation.ts";

const schema: Shape<typeof source> = {
  items: [{ id: "text", kind: "text", name: "text", aliases: ["text"] }],
  rows: [{
    id: "text", path: ["text"], place: "nullable", story: "nullable", period: "text",
    ref: "text", action: "text", summary: "text", note: "blank", people: ["text"],
  }],
};
const kinds = new Set(["建筑", "空间", "器物", "设施", "纪念物"]);

/** Validate the separate source table. Paths here are relative to objects.json. */
export function auditObjects(input: unknown, atlas: Atlas): Issue[] {
  const issues: Issue[] = [];
  const error = (path: string, message: string) => issues.push({ severity: "error", path, message });
  try {
    if (!checkShape(input, schema, "$", error)) return issues;
    const { items, rows } = input as typeof source;
    const { index, unique, ranges } = checks(error);
    const itemIds = index("items", items);
    index("rows", rows);
    items.forEach(({ kind, name, aliases }, i) => {
      if (!kinds.has(kind)) error(`items[${i}].kind`, "类别应为建筑、空间、器物、设施或纪念物。");
      unique(aliases, `items[${i}].aliases`, name);
    });

    const periods = new Set(atlas.periods.map((p) => p.id));
    const places = new Set(atlas.places.map((p) => p.id));
    const people = new Set(atlas.people.map((p) => p.id));
    const stories = new Map(atlas.stories.map((s) => [s.id, s]));
    rows.forEach((row, i) => {
      const at = `rows[${i}]`;
      if (!row.path.length) error(`${at}.path`, "路径至少需要一个对象。");
      // A path may recur at a different event, but it cannot contain a cycle.
      unique(row.path, `${at}.path`);
      row.path.forEach((id, n) => {
        if (!itemIds.has(id)) error(`${at}.path[${n}]`, "在 items 中找不到该对象。");
      });
      unique(row.people, `${at}.people`);
      row.people.forEach((id, n) => {
        if (!people.has(id)) error(`${at}.people[${n}]`, "图集中找不到该人物。");
      });
      if (!periods.has(row.period)) error(`${at}.period`, "图集中找不到该时期。");
      if (row.place !== null && !places.has(row.place)) error(`${at}.place`, "图集中找不到该地点。");
      const refs = ranges(row.ref, `${at}.ref`);
      if (row.story === null) return;
      if (row.place === null) error(`${at}.place`, "关联故事须有对应地点，无城背景应将地点和故事都标为 null。");
      const story = stories.get(row.story);
      if (!story) return error(`${at}.story`, "图集中找不到该故事。");
      checkObjectStory(row, story, refs, parseRef(story.ref), (key, message) => error(`${at}.${key}`, message));
    });
  } catch {
    error("$", "无法安全读取建筑与器物资料。");
  }
  return issues;
}
