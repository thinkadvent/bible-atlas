import assert from "node:assert/strict";
import test from "node:test";
import atlas from "../data/atlas.json" with { type: "json" };
import family from "../data/family.json" with { type: "json" };
import { verseCount } from "../src/atlas/references.ts";
import { createNotebook, exportBackup, noteLimit, targetKey } from "../src/atlas/notebook/model.ts";

const byId = (rows) => Object.fromEntries(rows.map((row) => [row.id, row]));
const index = {
  journeys: byId(atlas.journeys),
  stories: byId(atlas.stories),
  person: byId(atlas.people),
  family: byId([...atlas.people, ...family.extra]),
  place: byId(atlas.places),
};
const person = { kind: "person", id: "abraham" };
const place = { kind: "place", id: "ur" };
const relative = { kind: "family", id: "bd-enosh_1" };
const passage = (selection) => ({ kind: "passage", selection });
const range = passage({ book: "acts", chapter: 16, verse: 12, through: 15 });
const marked = (target, note = "") => ({ target, saved: true, note });
const notesKey = "atlas:notebook:v1";
const savedKey = "atlas:saved";

function fixture() {
  const data = new Map();
  const storage = {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
  };
  return { data, storage, ...createNotebook(index, () => storage) };
}

test("旧收藏保持故事与旅程 ID 数组，笔记独立存放；两个键分别容错", () => {
  const book = fixture();
  const original = JSON.stringify([
    "abraham", "constructor", "__proto__", ["ark-rests"], null, "abraham", "missing", "ark-rests",
  ]);
  book.data.set(savedKey, original);
  book.data.set(notesKey, "{");
  const initial = book.load();
  assert.deepEqual(initial.saved, ["abraham", "ark-rests"]);
  assert.deepEqual(initial.entries, []);
  const edited = book.update(initial, person, { note: "观察" });
  assert.equal(book.data.get(savedKey), original);
  book.toggle(edited, "abraham");
  assert.equal(book.data.get(savedKey), '["ark-rests"]');
  book.data.set(savedKey, "{");
  assert.deepEqual(book.load().entries, edited.entries);
  assert.deepEqual(book.load().saved, []);
  book.data.set(notesKey, JSON.stringify([
    null, {}, marked({ kind: "person", id: "__proto__" }), marked(place), marked(place),
    marked(range, "要点"), { ...marked(person), saved: 1 }, marked(relative, 12),
  ]));
  assert.deepEqual(book.load().entries, [marked(place), marked(range, "要点")]);
});

test("同 ID 的档案与家谱、书卷与章、单节与范围互不覆盖；相同起止节归入单节", () => {
  const book = fixture();
  const verse = passage({ book: "acts", chapter: 16, verse: 12 });
  const targets = [
    person, { kind: "family", id: "abraham" }, relative, place,
    passage({ book: "acts" }), passage({ book: "acts", chapter: 16 }), verse, range,
  ];
  let state = book.load();
  for (const target of targets) state = book.update(state, target, { saved: true });
  assert.equal(new Set(state.entries.map((row) => targetKey(row.target))).size, targets.length);
  state = book.update(state, passage({ ...verse.selection, through: 12 }), { note: "单节" });
  assert.equal(state.entries.length, targets.length);
  assert.deepEqual(state.entries[0], marked(verse, "单节"));
  assert.deepEqual(state.entries[1], marked(range));
  assert.deepEqual(book.load(), state);
});

test("取消收藏不删除笔记，删除笔记不取消收藏，两者皆空才移除", () => {
  const book = fixture();
  let state = book.update(book.load(), relative, { note: "  我的观察\n第二行  " });
  assert.deepEqual(state.entries, [{ target: relative, saved: false, note: "我的观察\n第二行" }]);
  state = book.update(state, relative, { saved: true });
  state = book.update(state, relative, { note: "修改" });
  state = book.update(state, relative, { saved: false });
  assert.equal(state.entries[0].note, "修改");
  state = book.update(state, relative, { note: "" });
  assert.deepEqual(state.entries, []);
  state = book.update(state, person, { saved: true });
  state = book.update(state, person, { note: "补记" });
  state = book.update(state, person, { note: "" });
  assert.deepEqual(book.load().entries, [marked(person)]);
});

test("只保存目标引用与手写内容，不序列化阅读器对象；备份可还原到空环境", () => {
  const book = fixture();
  const sample = "仅供测试的临时字段";
  const target = { ...range, selection: { ...range.selection, text: sample }, source: sample };
  let state = book.toggle(book.load(), "abraham");
  state = book.update(state, target, { note: "想法" });
  state = book.update(state, { ...place, description: sample }, { saved: true });
  assert.ok(!book.data.get(notesKey).includes(sample));
  const backup = exportBackup({ ...state, index: sample });
  assert.ok(!backup.includes(sample));
  assert.deepEqual(JSON.parse(backup), {
    format: "atlas:notebook", version: 1, saved: ["abraham"],
    entries: [marked(place), { target: range, saved: false, note: "想法" }],
  });
  const other = fixture();
  other.merge(other.load(), other.readBackup(backup));
  assert.deepEqual(other.load(), state);
});

test("导入严格拒绝坏版本、未知字段、重复记录、越界经节及混入的无效条目，校验不写入", () => {
  const book = fixture();
  book.update(book.load(), person, { note: "保留" });
  const before = new Map(book.data);
  const original = JSON.parse(exportBackup({ saved: ["abraham"], entries: [marked(place)] }));
  for (const text of ["", "[", "null", "[]", "{}"]) assert.equal(book.readBackup(text), undefined);
  for (const patch of [
    { format: "unknown" }, { version: 2 }, { source: "多余字段" }, { saved: {} },
    { saved: ["abraham", "abraham"] }, { saved: ["constructor"] }, { saved: ["ur"] },
    { entries: null }, { entries: [marked(place), marked(place)] },
  ]) {
    assert.equal(book.readBackup(JSON.stringify({ ...original, ...patch })), undefined);
  }
  const badRows = [
    null, [], { ...marked(person), text: "多余字段" }, { ...marked(person), saved: "true" },
    { target: person, saved: false, note: "   " }, marked(relative, "字".repeat(noteLimit + 1)),
    marked({ kind: "person", id: relative.id }), marked({ kind: "place", id: "constructor" }),
    marked({ kind: "family", id: "__proto__" }), marked({ kind: "story", id: "ark-rests" }),
    marked({ ...range, id: "acts" }), marked(passage({ ...range.selection, text: "多余字段" })),
    ...[
      { book: "toString" }, { book: "acts", verse: 1 }, { book: "acts", chapter: 0 },
      { book: "acts", chapter: 29 }, { book: "acts", chapter: 16, through: 15 },
      { ...range.selection, verse: "12" }, { ...range.selection, verse: 1.5 },
      { ...range.selection, verse: 0 }, { ...range.selection, through: 11 },
      { ...range.selection, through: verseCount("acts", 16) + 1 },
    ].map((selection) => marked(passage(selection))),
  ];
  for (const row of badRows) {
    const text = JSON.stringify({ ...original, entries: [marked(place), row] });
    assert.equal(book.readBackup(text), undefined);
  }
  assert.deepEqual(book.data, before);
});

test("重复导入幂等，补充缺失收藏与笔记，冲突时不覆盖本机笔记", () => {
  const book = fixture();
  let state = book.toggle(book.load(), "abraham");
  state = book.update(state, person, { note: "本机" });
  state = book.update(state, place, { saved: true });
  const backup = book.readBackup(exportBackup({
    saved: ["ark-rests", "abraham"],
    entries: [marked(person, "另一个版本"), marked(place, "补记"), marked(range)],
  }));
  const merged = book.merge(state, backup);
  assert.deepEqual(merged.saved, ["abraham", "ark-rests"]);
  assert.deepEqual(merged.entries, [marked(place, "补记"), marked(person, "本机"), marked(range)]);
  assert.deepEqual(book.merge(merged, backup), merged);
  assert.deepEqual(book.load(), merged);
});

test("禁用本机存储仍可切换收藏、记笔记与迁移；单键写入失败不会被另一键掩盖", () => {
  const blocked = createNotebook(index, () => { throw new Error("不可用"); });
  let state = blocked.toggle(blocked.load(), "ark-rests");
  state = blocked.update(state, range, { note: "离线记录" });
  assert.equal(state.temporary, true);
  assert.equal(state.notesTemporary, true);
  assert.equal(state.entries[0].note, "离线记录");
  const backup = blocked.readBackup(exportBackup(state));
  assert.deepEqual(blocked.merge(blocked.load(), backup), state);
  const book = fixture();
  const write = book.storage.setItem;
  book.storage.setItem = (key, value) => {
    if (key === notesKey) throw new Error("已满");
    write(key, value);
  };
  state = book.merge(book.load(), backup);
  state = book.toggle(state, "abraham");
  assert.equal(state.temporary, false);
  assert.equal(state.notesTemporary, true);
  assert.equal(state.entries[0].note, "离线记录");
  book.storage.setItem = write;
  state = book.update(state, place, { saved: true });
  assert.equal(state.notesTemporary, false);
  assert.deepEqual(book.load(), state);
});
