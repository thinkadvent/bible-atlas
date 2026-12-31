import assert from "node:assert/strict";
import test from "node:test";
import atlas from "../data/atlas.json" with { type: "json" };
import objects from "../data/objects.json" with { type: "json" };
import { buildings, objectRecords, otherAccounts, structure } from "../src/atlas/objects.ts";
import { auditObjects } from "../src/editor/objects.ts";
import { audit } from "../src/editor/validation.ts";

const row = (id) => objectRecords.find((r) => r.id === id);
function change(id, updates, source = atlas) {
  const copy = structuredClone(objects);
  const i = copy.rows.findIndex((r) => r.id === id);
  Object.assign(copy.rows[i], updates);
  return auditObjects(copy, source).map((e) => e.path.replace(`rows[${i}].`, ""));
}

test("首批分三城，所罗门殿与第二圣殿分期，示剑见证石不是室内陈设", () => {
  assert.deepEqual(auditObjects(objects, atlas), []);
  assert.deepEqual([...buildings].map(([id, rows]) => [id, rows.length]), [
    ["jerusalem", 8], ["shiloh", 2], ["shechem", 3],
  ]);
  assert.deepEqual(row("tablets-in-ark").path, ["solomon-temple", "temple-inner", "ark", "tablets"]);
  assert.deepEqual(buildings.get("jerusalem").filter((r) => r.period === "return").map((r) => r.item.id),
    ["temple-vessels", "restored-altar", "second-temple"]);
  assert.deepEqual(row("stone-at-shechem").path, ["witness-stone"]);
  assert.deepEqual(row("stone-at-shechem").people, ["joshua"]);
  assert.deepEqual(row("returnees-rebuild-altar").people, ["joshua-priest", "zerubbabel"]);
  assert.match(atlas.stories.find((s) => s.id === "temple-dedication").summary, /所罗门召集.*祭司把约柜/);
});

test("会幕结构有十一处对应说明；无城无故事，按实体对照约柜，不因同名合并两个至圣所", () => {
  assert.deepEqual([...structure.keys()].sort(), [
    "ark", "basin", "bread-table", "burnt-altar", "court", "incense-altar",
    "lampstand", "mercy-seat", "tent-holy", "tent-inner", "veil",
  ]);
  assert.equal(objectRecords.filter((r) => r.place === null).length, structure.size);
  for (const r of structure.values()) {
    assert.equal(r.story, null);
    assert.equal(r.path[0], "tabernacle");
    assert.ok(r.ranges.every(({ book }) => book === "exodus"));
  }
  assert.deepEqual(otherAccounts(structure.get("ark")).map((r) => r.id), ["ark-in-temple", "ark-from-shiloh"]);
  assert.deepEqual(otherAccounts(structure.get("tent-inner")), []);
  assert.equal(row("ark-from-shiloh").story, null);
});

test("关联检查拒绝只覆盖首段、只相交或跨越出处空隙的节段", () => {
  const id = "tabernacle-at-shiloh";
  assert.deepEqual(change(id, { ref: "书18:1；18:9–10" }), []);
  for (const ref of ["书18:1；18:11", "书18:1–11", "书18:1；王上8:6", "书18:1；18:999"])
    assert.deepEqual(change(id, { ref }), ["ref"]);
  const copy = structuredClone(atlas);
  copy.stories.find((r) => r.id === "assembly-shiloh").ref = "书18:1–3；18:5–10";
  assert.deepEqual(change(id, { ref: "书18:1–3；18:5" }, copy), []);
  assert.deepEqual(change(id, { ref: "书18:1–5" }, copy), ["ref"]);
});

test("拒绝悬空身份、错城错期、循环路径和隐式空值", () => {
  for (const [edit, field] of [
    [{ story: "not-a-story" }, "story"], [{ period: "return" }, "period"],
    [{ place: "shiloh" }, "place"], [{ place: null }, "place"], [{ place: undefined }, "place"],
    [{ people: ["nobody"] }, "people[0]"], [{ path: ["missing"] }, "path[0]"],
    [{ path: [] }, "path"], [{ path: ["ark", "ark"] }, "path[1]"],
  ]) assert.ok(change("ark-in-temple", edit).includes(field));
  const invalid = structuredClone(objects);
  invalid.rows[1].id = invalid.rows[0].id;
  invalid.items[1].id = invalid.items[0].id;
  invalid.items[2].kind = "地点";
  const paths = auditObjects(invalid, atlas).map((issue) => issue.path);
  for (const path of ["rows[1].id", "items[1].id", "items[2].kind"]) assert.ok(paths.includes(path));
});

test("编辑器五表副本的错误指向可编辑字段，重排后仍按故事 ID 复核", () => {
  for (const [field, value] of [["ref", "王上8:1–8"], ["period", "return"], ["places", ["shiloh"]]]) {
    const copy = structuredClone(atlas);
    copy.stories.reverse();
    const i = copy.stories.findIndex((s) => s.id === "temple-dedication");
    copy.stories[i][field] = value;
    assert.ok(audit(copy).some((issue) =>
      issue.severity === "error" && issue.path === `stories[${i}].${field}` && issue.message.includes("建筑与器物")));
  }
});
