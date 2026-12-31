import assert from "node:assert/strict";
import test from "node:test";
import atlas from "../data/atlas.json" with { type: "json" };
import family from "../data/family.json" with { type: "json" };
import notes from "../data/place-notes.json" with { type: "json" };
import { passages } from "../src/atlas/references.ts";
import { groupEvents, readingRefs } from "../src/atlas/encyclopedia/events.ts";
import { descent, relationshipPath } from "../src/atlas/encyclopedia/relationships.ts";

function index(links) {
  const graph = new Map();
  for (const link of links) {
    for (const id of [link.from, link.to]) {
      if (!graph.has(id)) graph.set(id, []);
      graph.get(id).push(link);
    }
  }
  return graph;
}
const graph = index(family.links);
const path = (from, to) => relationshipPath(graph, from, to);

function assertReversible(from, to, records = graph) {
  const forward = relationshipPath(records, from, to);
  const backward = relationshipPath(records, to, from);
  assert.ok(forward && backward);
  assert.equal(forward.length, backward.length);
  assert.equal(new Set([from, ...forward.map((s) => s.to)]).size, forward.length + 1);
  for (const [i, step] of forward.entries()) {
    const reverse = backward.at(-1 - i);
    assert.equal(step.link, reverse.link);
    assert.equal(step.from, reverse.to);
    assert.equal(step.to, reverse.from);
    assert.equal(step.fromRole, reverse.toRole);
    assert.equal(step.toRole, reverse.fromRole);
  }
  return forward;
}

test("每条独立关系可双向查到；按查询方向给出称谓，出处、说明和推定标记保留原记录", () => {
  for (const link of family.links) {
    const { from, to, role, inverse } = link;
    const pair = new Map([[from, [link]], [to, [link]]]);
    assert.deepEqual(relationshipPath(pair, from, to), [
      { from, to, fromRole: role, toRole: inverse, link },
    ]);
    assert.deepEqual(relationshipPath(pair, to, from), [
      { from: to, to: from, fromRole: inverse, toRole: role, link },
    ]);
  }
});

test("以人物 ID 定位同名者，双向查多段亲子关系，不把同名当作本人", () => {
  const members = [...atlas.people, ...family.extra];
  const identities = members.map((p) => `${p.name} · ${p.identity}`);
  assert.equal(new Set(identities).size, members.length);
  const josephs = members.filter((p) => p.name === "约瑟").map((p) => p.id);
  for (const id of ["joseph", "joseph-nazareth", "joseph-arimathea"]) {
    assert.ok(josephs.includes(id));
  }
  assert.deepEqual(path("abraham", "joseph").map((s) => s.to), [
    "isaac", "jacob", "joseph",
  ]);
  assert.deepEqual(path("joseph", "abraham").map((s) => s.toRole), [
    "父亲", "父亲", "父亲",
  ]);
  assert.deepEqual(path("nahor-brother", "bd-nahor_1").map((s) => s.to), [
    "terah", "bd-nahor_1",
  ]);
  assert.deepEqual(path("joseph", "joseph"), []);
  assert.equal(path("joseph", "joseph-arimathea"), null);
});

test("路得为大卫的曾祖母；约兰到乌西雅不走省略三代的世系捷径", () => {
  for (const ids of [
    ["ruth", "obed", "jesse", "david"],
    ["jehoram-judah", "bd-ahaziah_2", "bd-joash_3", "bd-amaziah_1", "uzziah"],
  ]) {
    const down = path(ids[0], ids.at(-1));
    const up = path(ids.at(-1), ids[0]);
    assert.deepEqual(down.map((s) => s.to), ids.slice(1));
    assert.deepEqual(up.map((s) => s.to), ids.toReversed().slice(1));
    assert.ok(down.every((s) => s.link.kind === "parent"));
    assert.deepEqual(descent(down), descent(up));
  }
  assert.deepEqual(path("david", "ruth").map((s) => s.toRole), ["父亲", "父亲", "母亲"]);
  assert.ok(graph.get("jehoram-judah").some((l) => l.to === "uzziah" && l.kind === "lineage"));
});

test("亚伯拉罕到流珥有两条等长亲子链，交换后仍沿家谱上溯的同一支", () => {
  const down = assertReversible("abraham", "reuel-esau");
  const up = path("reuel-esau", "abraham");
  assert.deepEqual(down.map((s) => s.to), ["isaac", "esau", "reuel-esau"]);
  assert.deepEqual(up.map((s) => s.toRole), ["父亲", "父亲", "父亲"]);
  assert.deepEqual(down.map((s) => s.toRole), ["儿子", "儿子", "儿子"]);
  assert.deepEqual(descent(down), descent(up));
});

test("混合路径遇到等长分支，交换端点不换支、不改监护或世系证据", () => {
  const guardian = assertReversible("abraham", "naomi");
  assert.equal(guardian.at(-1).link.kind, "guardian");
  assert.equal(guardian.at(-1).toRole, "照管人");
  assert.ok(guardian.some((s) => s.link.kind === "lineage"));
  assert.equal(descent(guardian), null);
  assertReversible("joseph", "moses");
  assertReversible("noah", "ruth");
  assertReversible("joseph-nazareth", "jesus");
});

test("族系有环仍只经过每人一次，不能越过断开的分支", () => {
  const loop = index([
    ["a", "b"], ["b", "c"], ["c", "a"], ["c", "d"], ["e", "f"],
  ].map(([from, to]) => ({ from, to, kind: "lineage", role: "族系上代", inverse: "族系后人" })));
  const steps = assertReversible("a", "d", loop);
  assert.deepEqual(steps.map((s) => s.to), ["c", "d"]);
  assert.equal(descent(steps), null);
  assert.equal(relationshipPath(loop, "b", "e"), null);
  assert.equal(relationshipPath(loop, "e", "b"), null);
});

test("监护、跨代世系、支派和推定关系不会变成明载亲子", () => {
  for (const [from, to] of [
    ["joseph-nazareth", "jesus"],
    ["mordecai", "esther"],
    ["naomi", "obed"],
  ]) {
    const [step] = path(to, from);
    assert.equal(step.link.kind, "guardian");
    assert.equal(step.toRole, "照管人");
    assert.equal(descent([step]), null);
  }
  assert.equal(path("jesus", "mary")[0].toRole, "母亲");
  assert.equal(path("joseph-nazareth", "jacob-matthew")[0].toRole, "父亲");
  assert.equal(path("joseph-nazareth", "bd-eli_2")[0].toRole, "路加谱上代");
  assert.equal(path("jacob", "zerubbabel")[0].link.kind, "lineage");
  assert.equal(path("benjamin", "paul")[0].link.kind, "lineage");
  assert.equal(descent(path("paul", "benjamin")), null);
  assert.equal(path("reuben", "simeon")[0].link.basis, "inferred");
  assert.equal(path("david", "jesus").at(-1).link.kind, "guardian");
});

test("不从配偶补亲子，不从共同子女补配偶；没有路径不等于本人", () => {
  assert.deepEqual(path("sarah", "ishmael").map((s) => [s.to, s.link.kind]), [
    ["abraham", "spouse"], ["ishmael", "parent"],
  ]);
  assert.deepEqual(path("judah", "tamar-judah").map((s) => s.link.kind), [
    "parent", "parent",
  ]);
  assert.equal(descent(path("judah", "tamar-judah")), null);
  assert.equal(path("abraham", "sarah")[0].link.kind, "spouse");
  assert.ok(graph.has("paul") && graph.has("peter"));
  assert.equal(path("paul", "peter"), null);
  assert.equal(path("habakkuk", "abraham"), null);
  assert.deepEqual(path("habakkuk", "habakkuk"), []);
});

test("按图集顺序分期，保留每则故事原有的人物、地点和出处", () => {
  for (const [type, items] of [["places", atlas.places], ["people", atlas.people]]) {
    for (const { id } of items) {
      const events = atlas.stories.filter((s) => s[type].includes(id));
      const groups = groupEvents(atlas.periods, events);
      const eras = atlas.periods.filter((p) => events.some((s) => s.period === p.id));
      assert.deepEqual(groups.map((g) => g.era), eras, id);
      for (const { era, stories } of groups) {
        assert.deepEqual(stories, events.filter((s) => s.period === era.id), id);
      }
      assert.equal(groups.flatMap((g) => g.stories).length, events.length);
    }
  }
  assert.deepEqual(groupEvents(atlas.periods, []), []);
});

test("别名、地名、关系和故事的每段出处均可独立进入目录，省略书名时补全", () => {
  assert.deepEqual(readingRefs(notes.bethel.ref), [
    "创世记 12:8", "创世记 28:10–19", "列王纪上 12:28–33",
  ]);
  const refs = [
    ...atlas.people.map((p) => p.aliasRef).filter(Boolean),
    ...[...atlas.stories, ...Object.values(notes), ...family.links].map((r) => r.ref),
  ];
  for (const ref of refs) {
    const parts = readingRefs(ref);
    assert.ok(parts.length, ref);
    assert.deepEqual(parts.flatMap(passages), passages(ref), ref);
  }
  assert.deepEqual(readingRefs("未注明"), []);
});
