import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import atlas from "../data/atlas.json" with { type: "json" };
import bookGuides from "../data/book-guides.json" with { type: "json" };
import family from "../data/family.json" with { type: "json" };
import glossary from "../data/glossary.json" with { type: "json" };
import lessons from "../data/lessons.json" with { type: "json" };
import modernBorders from "../data/maps/modern-borders.json" with { type: "json" };
import modern from "../data/modern.json" with { type: "json" };
import notes from "../data/place-notes.json" with { type: "json" };
import world from "../data/world.json" with { type: "json" };
import game from "../godot/atlas.json" with { type: "json" };
import { books, passages, verseCount } from "../src/atlas/references.ts";

test("每卷均有导读，人物别名与地名有依据", () => {
  const volumes = new Set(
    atlas.stories.flatMap((s) => passages(s.ref).map((r) => r.book)),
  );
  for (const book of books) assert.ok(volumes.has(book.id), book.name);
  for (const p of atlas.people) {
    assert.ok(p.identity && p.summary, p.id);
    const names = [p.name, ...p.aliases];
    assert.equal(new Set(names).size, names.length, p.id);
    if (p.aliases.length) assert.ok(passages(p.aliasRef).length, p.id);
  }
  assert.equal(Object.keys(notes).length, atlas.places.length);
  for (const place of atlas.places) {
    const note = notes[place.id];
    assert.ok(
      note.summary && note.aliases.length && passages(note.ref).length,
      place.id,
    );
    assert.ok(
      atlas.stories.some((s) => s.places.includes(place.id)),
      place.id,
    );
  }
});

test("游戏与图集共享全部原始记录、书卷、经节及地图图层", () => {
  const { version, periods, people, stories, journeys } = atlas;
  const shared = {
    version, periods, people, stories, journeys, books, lessons, glossary, bookGuides,
    family, modern, modernBorders, world,
  };
  for (const [key, rows] of Object.entries(shared)) {
    assert.deepEqual(
      game[key],
      rows,
      `${key} 已变更，请重新运行 npm run export:godot`,
    );
  }
  assert.deepEqual(
    game.references,
    atlas.stories.flatMap((s) =>
      passages(s.ref).map((r) => ({ ...r, story: s.id })),
    ),
  );
  for (const path of [game.map.file, game.map.routes, game.map.regions]) {
    const read = (dir) =>
      readFileSync(new URL(`../${dir}/${path}`, import.meta.url));
    assert.ok(read("data").equals(read("godot")), path);
  }
});

test("各时期课程可按步骤读取，测验答案是有效的零基下标", () => {
  const stories = new Map(atlas.stories.map((s) => [s.id, s]));
  assert.deepEqual(
    lessons.map((lesson) => lesson.id).sort(),
    atlas.periods.map((period) => period.id).sort(),
  );
  for (const { id, title, intro, steps, quiz } of lessons) {
    assert.ok(title.trim() && intro.trim() && steps.length, id);
    for (const step of steps) {
      assert.equal(stories.get(step.story)?.period, id, step.story);
      assert.ok(step.focus.trim(), step.story);
    }
    const { question, choices, correct, explanation, ref } = quiz;
    assert.ok(question.trim() && explanation.trim() && passages(ref).length, id);
    assert.ok(choices.length >= 2 && choices.every((c) => c.trim()), id);
    assert.equal(new Set(choices).size, choices.length, id);
    assert.ok(Number.isInteger(correct) && choices[correct], id);
  }
});

test("词条可按时期筛选，书卷导读链接到引用本卷的故事", () => {
  const periods = new Set(atlas.periods.map((p) => p.id));
  const stories = new Map(atlas.stories.map((s) => [s.id, s]));
  assert.ok(glossary.length);
  assert.equal(new Set(glossary.map((entry) => entry.id)).size, glossary.length);
  for (const entry of glossary) {
    const { id, term, group, definition, story, ref } = entry;
    assert.ok(id.trim() && term.trim() && group.trim() && definition.trim(), id);
    assert.ok(stories.has(story) && passages(ref).length, id);
    assert.ok(entry.periods.length && entry.periods.every((p) => periods.has(p)), id);
    assert.equal(new Set(entry.periods).size, entry.periods.length, id);
  }
  assert.deepEqual(Object.keys(bookGuides).sort(), books.map((b) => b.id).sort());
  for (const [id, guide] of Object.entries(bookGuides)) {
    assert.ok(guide.overview.trim() && guide.question.trim(), id);
    const story = stories.get(guide.story);
    assert.ok(story && passages(story.ref).some((r) => r.book === id), id);
  }
});

test("家谱两端均可通过唯一人物 ID 查到，关系有明确类别和经文依据", () => {
  const members = new Set(atlas.people.map((p) => p.id));
  for (const { id, name, identity } of family.extra) {
    assert.ok(id.trim() && name.trim() && identity.trim(), id);
    assert.ok(!members.has(id), `家谱人物 ID 重复：${id}`);
    members.add(id);
  }
  const kinds = new Set(["parent", "spouse", "lineage", "guardian", "sibling"]);
  assert.ok(family.links.length);
  for (const { from, to, kind, ref, note } of family.links) {
    const link = `${from} → ${to}`;
    assert.ok(members.has(from) && members.has(to), link);
    assert.notEqual(from, to, link);
    assert.ok(kinds.has(kind) && note.trim() && passages(ref).length, link);
  }
});

test("家谱没有重复关系、亲子循环或多父多母，跨代与收养不改写为亲子", () => {
  const pairs = new Set();
  const parents = new Map();
  for (const { from, to, kind, role, inverse, basis } of family.links) {
    const pair = [from, to].sort().join("|");
    assert.ok(!pairs.has(pair), pair);
    pairs.add(pair);
    assert.ok(role && inverse && ["curated", "explicit", "inferred"].includes(basis), pair);
    if (kind !== "parent") continue;
    if (!parents.has(to)) parents.set(to, new Map());
    assert.ok(!parents.get(to).has(role), `${to}：重复的${role}`);
    parents.get(to).set(role, from);
  }
  const visited = new Set();
  const stack = new Set();
  function visit(id) {
    assert.ok(!stack.has(id), `家谱循环：${id}`);
    if (visited.has(id)) return;
    stack.add(id);
    for (const parent of parents.get(id)?.values() ?? []) visit(parent);
    stack.delete(id);
    visited.add(id);
  }
  for (const id of parents.keys()) visit(id);
  assert.equal(parents.get("esther").get("父亲"), "bd-abihail_5");
  assert.equal(parents.get("jesus").get("母亲"), "mary");
  assert.ok(!parents.get("jesus").has("父亲"));
  assert.equal(parents.get("joseph-nazareth").get("父亲"), "jacob-matthew");
  assert.ok(family.links.some((e) => e.from === "bd-eli_2" && e.to === "joseph-nazareth" && e.kind === "lineage"));
});

function relation(from, to) {
  return family.links.find((e) => e.from === from && e.to === to);
}

function childrenOf(id, role) {
  return new Set(family.links
    .filter((e) => e.kind === "parent" && e.from === id && e.role === role)
    .map((e) => e.to));
}

function spousesOf(id) {
  return new Set(family.links
    .filter((e) => e.kind === "spouse" && (e.from === id || e.to === id))
    .map((e) => e.from === id ? e.to : e.from));
}

test("亚伯拉罕八子分别归入撒拉、夏甲、基土拉，犹大与她玛共育不表婚配", () => {
  const six = ["bd-zimran_1", "bd-jokshan_1", "bd-medan_1", "midian-son", "bd-ishbak_1", "bd-shuah_1"];
  assert.deepEqual(childrenOf("abraham", "父亲"), new Set(["isaac", "ishmael", ...six]));
  assert.deepEqual(childrenOf("sarah", "母亲"), new Set(["isaac"]));
  assert.deepEqual(childrenOf("hagar", "母亲"), new Set(["ishmael"]));
  assert.deepEqual(childrenOf("keturah", "母亲"), new Set(six));
  assert.deepEqual(childrenOf("tamar-judah", "母亲"), new Set(["perez", "zerah"]));
  for (const child of ["perez", "zerah"]) assert.ok(childrenOf("judah", "父亲").has(child));
  assert.ok(!spousesOf("judah").has("tamar-judah"));
});

test("士师记 18:30 的摩西、革舜与出埃及记共用身份，约拿单不是扫罗之子", () => {
  assert.deepEqual(new Set(family.mentions["judges:18"]["30"]),
    new Set(["dan", "moses", "gershom", "bd-jonathan_1"]));
  assert.ok(!family.extra.some((p) => ["bd-manasseh_2", "bd-gershom_2"].includes(p.id)));
  assert.ok(childrenOf("moses", "父亲").has("gershom"));
  assert.ok(childrenOf("gershom", "父亲").has("bd-jonathan_1"));
  assert.ok(childrenOf("saul", "父亲").has("jonathan"));
});

test("祖孙与王室称谓不作直接亲子", () => {
  const grandmother = relation("bd-maacah_3", "bd-asa_1");
  assert.equal(grandmother.kind, "lineage");
  assert.equal(grandmother.role, "祖母");
  assert.equal(grandmother.inverse, "孙子");
  assert.match(grandmother.note, /亚比央.*祖母/);
  assert.ok(childrenOf("bd-abijam_1", "父亲").has("bd-asa_1"));
  const royal = relation("bd-nebuchadnezzar_1", "bd-belshazzar_1");
  assert.equal(royal.kind, "lineage");
  assert.equal(royal.ref, "但以理书 5:2");
  assert.match(royal.note, /不.*生父/);
  assert.doesNotMatch(family.extra.find((p) => p.id === royal.to).identity, /尼布甲尼撒的儿子/);
});

test("历代志区分玛吉与罗波安两家的玛迦、婚配与母子", () => {
  assert.deepEqual(spousesOf("bd-machir_1"), new Set(["bd-maacah_5"]));
  assert.ok(childrenOf("bd-maacah_5", "母亲").has("bd-peresh_1"));
  assert.ok(family.mentions["1-chronicles:7"]["15"].includes("bd-zelophehad_1"));
  assert.ok(childrenOf("bd-hepher_1", "父亲").has("bd-zelophehad_1"));
  assert.equal(relation("manasseh", "bd-zelophehad_1").kind, "lineage");
  assert.deepEqual(spousesOf("rehoboam"), new Set(["bd-mahalath_2", "bd-abihail_4", "bd-maacah_3"]));
  assert.ok(!relation("bd-abihail_4", "bd-mahalath_2"));
  const sons = ["bd-jeush_5", "bd-shemariah_2", "bd-zaham_1"];
  assert.deepEqual(childrenOf("bd-abihail_4", "母亲"), new Set(sons));
  for (const son of sons) assert.equal(relation("bd-abihail_4", son).basis, "inferred");
  assert.deepEqual(childrenOf("bd-maacah_3", "母亲"),
    new Set(["bd-abijam_1", "bd-attai_3", "bd-ziza_2", "bd-shelomith_4"]));
});

test("伯特利祭司亚玛谢不继承代上六章同名者的家谱", () => {
  for (const verse of [10, 12, 14, 16]) {
    const ids = family.mentions["amos:7"][verse];
    assert.ok(ids.includes("amaziah-priest"));
    assert.ok(!ids.includes("bd-amaziah_3"));
  }
  assert.ok(family.mentions["1-chronicles:6"][45].includes("bd-amaziah_3"));
  assert.ok(!family.mentions["1-chronicles:6"][45].includes("amaziah-priest"));
});

test("目录不把同名人物、族群或另一版的节号当成本节人物", () => {
  const m = family.mentions;
  assert.ok(m["acts:12"][2].includes("james-zebedee"));
  assert.deepEqual(m["acts:12"][17], ["james-jerusalem"]);
  assert.ok(m["acts:21"][18].includes("james-jerusalem"));
  assert.ok(m["acts:1"][13].includes("bd-philip_1"));
  assert.ok(m["acts:8"][27].includes("bd-philip_3"));
  assert.deepEqual(m["acts:7"][60], ["paul"]);
  assert.equal(m["acts:8"][1], undefined);
  assert.deepEqual(m["romans:16"][24], ["bd-erastus_2", "bd-quartus_1"]);
  assert.ok(m["revelation:1"][9].includes("john-patmos"));
  assert.ok(!m["revelation:1"][9].includes("john"));
  assert.ok(!m["revelation:2"][14].includes("jacob"));
  assert.ok(m["exodus:32"][13].includes("jacob"));
  assert.ok(m["genesis:29"][5].includes("nahor-brother"));
  assert.ok(m["ezra:3"][2].includes("joshua-priest"));
  assert.ok(!relation("bd-eliakim_2", "bd-jerahmeel_3"));
  assert.ok(!relation("bd-mattaniah_1", "bd-malchijah_10"));
  assert.ok(!relation("phinehas", "bd-eleazar_6"));
  assert.equal(relation("phinehas-eleazar", "bd-eleazar_6").kind, "parent");
});

test("经节姓名索引覆盖新旧约，所有人物、章号和节号均可解析", () => {
  const members = new Set([...atlas.people, ...family.extra].map((p) => p.id));
  // These verse numbers are footnote references in the atlas's numbering system.
  const footnotes = new Set([
    "matthew:18:11", "matthew:23:14", "mark:7:16", "mark:15:28",
    "luke:17:36", "luke:23:17", "john:5:4", "acts:8:37",
    "acts:15:34", "acts:24:7", "acts:28:29",
  ]);
  const volumes = new Set();
  for (const [key, verses] of Object.entries(family.mentions)) {
    const [id, ch] = key.split(":");
    volumes.add(id);
    const book = books.find((b) => b.id === id);
    assert.ok(book && +ch >= 1 && +ch <= book.chapters, key);
    for (const [verse, ids] of Object.entries(verses)) {
      assert.ok(/^[1-9]\d*$/.test(verse) && ids.length, key);
      assert.ok(+verse <= verseCount(id, +ch), `${key}:${verse}`);
      assert.ok(!footnotes.has(`${key}:${verse}`), `${key}:${verse} 仅为脚注编号`);
      assert.equal(new Set(ids).size, ids.length);
      for (const person of ids) assert.ok(members.has(person), person);
    }
  }
  assert.deepEqual(volumes, new Set(books.slice(0, 66).map((b) => b.id)));
  assert.deepEqual(family.mentions["genesis:11"]["24"], ["bd-nahor_1", "terah"]);
  assert.ok(family.mentions["genesis:11"]["26"].includes("nahor-brother"));
  assert.ok(!family.mentions["genesis:1"]);
});

test("古今地名对照逐一覆盖图集地点，保留说明和来源", () => {
  assert.deepEqual(Object.keys(modern).sort(), atlas.places.map((p) => p.id).sort());
  for (const [id, { name, region, kind, note, source }] of Object.entries(modern)) {
    assert.ok(name.trim() && region.trim() && kind.trim() && note.trim() && source.trim(), id);
  }
});

test("现代边界图层保留争议标记、折线经纬度和地名标注", () => {
  const { source, lines, labels } = modernBorders;
  assert.ok(source.trim() && lines.length && labels.length);
  function checkPoint(point) {
    const [lon, lat] = point;
    assert.equal(point.length, 2);
    assert.ok(Number.isFinite(lon) && Math.abs(lon) <= 180);
    assert.ok(Number.isFinite(lat) && Math.abs(lat) <= 90);
  }
  for (const { disputed, points } of lines) {
    assert.equal(typeof disputed, "boolean");
    assert.ok(points.length >= 2);
    points.forEach(checkPoint);
  }
  for (const [name, ...point] of labels) {
    assert.ok(name.trim());
    checkPoint(point);
  }
});

test("世界史覆盖全部时期，事件可回到同一时期的故事", () => {
  const stories = new Map(atlas.stories.map((s) => [s.id, s]));
  assert.deepEqual(Object.keys(world).sort(), atlas.periods.map((p) => p.id).sort());
  for (const [id, { note, events }] of Object.entries(world)) {
    assert.ok(note.trim() && Array.isArray(events), id);
    assert.ok(id === "origins" || events.length, id);
    for (const { date, title, summary, source, story } of events) {
      assert.ok(date.trim() && title.trim() && summary.trim() && source.trim(), id);
      assert.equal(stories.get(story)?.period, id, `${id} / ${story}`);
    }
  }
});

test("地点索引区分故事关联和实际站次，保留每一次往返", () => {
  assert.equal(game.places.length, atlas.places.length);
  for (const place of atlas.places) {
    const { id, lon, lat } = place;
    const stories = atlas.stories.filter((s) => s.places.includes(id));
    const visits = atlas.journeys.flatMap((j) =>
      j.stops.flatMap((stop, stopIndex) =>
        stop.place === id
          ? [{ journey: j.id, stopIndex, story: stop.story }]
          : [],
      ),
    );
    assert.deepEqual(
      game.places.find((p) => p.id === id),
      {
        ...place,
        ...notes[id],
        x: Math.round((lon / 65) * game.map.width),
        y: Math.round(((53 - lat) / 43) * game.map.height),
        periods: [...new Set(stories.map((s) => s.period))],
        people: [...new Set(stories.flatMap((s) => s.people))],
        stories: stories.map((s) => s.id),
        visits,
      },
      id,
    );
  }
});
