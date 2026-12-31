import { test } from "node:test";
import assert from "node:assert/strict";
import atlas from "../data/atlas.json" with { type: "json" };
import regions from "../data/maps/regions.json" with { type: "json" };
import routes from "../data/maps/routes.json" with { type: "json" };
import game from "../godot/voyage.json" with { type: "json" };

const { periods, people, stories, journeys, places } = atlas;
const byId = (rows, id) => {
  const row = rows.find((r) => r.id === id);
  assert.ok(row, `未知的引用 ${id}`);
  return row;
};

test("图集目录完整，站点与故事、人物和时期互相对应", () => {
  assert.equal(periods.length, 12);
  assert.ok(people.length >= 20 && stories.length >= 40);
  for (const table of [people, places, periods, [...stories, ...journeys]]) {
    assert.equal(new Set(table.map((r) => r.id)).size, table.length);
  }
  for (const p of periods) {
    assert.ok(
      stories.some((s) => s.period === p.id),
      p.name,
    );
    assert.ok(
      regions.some((r) => r.period === p.id),
      p.name,
    );
  }
  for (const p of people)
    assert.ok(
      stories.some((s) => s.people.includes(p.id)),
      p.name,
    );
  for (const story of stories) {
    byId(periods, story.period);
    assert.ok(story.ref && story.title && story.summary);
    story.people.forEach((id) => byId(people, id));
    story.places.forEach((id) => byId(places, id));
  }
  for (const j of journeys) {
    byId(people, j.person);
    assert.ok(j.stops.length >= 2);
    for (const stop of j.stops) {
      const s = byId(stories, stop.story);
      assert.equal(s.period, j.period);
      assert.ok(s.people.includes(j.person), j.title);
      assert.ok(s.places.includes(stop.place), `${j.title} / ${s.title}`);
    }
  }
});

test("地理资料不超出底图，各时期区域闭合且附来源", () => {
  function valid([lon, lat]) {
    assert.ok(
      lon >= 0 && lon <= 65 && lat >= 10 && lat <= 53,
      `${lon}, ${lat}`,
    );
  }
  for (const p of places) {
    valid([p.lon, p.lat]);
    assert.ok(p.source && ["较确定", "传统", "推测"].includes(p.certainty));
  }
  const links = new Set(
    journeys.flatMap((j) =>
      j.stops.slice(1).map((stop, i) => `${j.stops[i].place}:${stop.place}`),
    ),
  );
  for (const [link, path] of Object.entries(routes)) {
    assert.ok(links.has(link), link);
    path.forEach(valid);
  }
  for (const r of regions) {
    byId(periods, r.period);
    assert.ok(r.source);
    valid(r.label);
    r.polygon.forEach(valid);
    assert.deepEqual(r.polygon[0], r.polygon.at(-1));
  }
});

test("游戏四站与保罗第二次旅程共享经文、故事、经纬度", () => {
  const journey = byId(journeys, "paul-2");
  const offset = journey.stops.findIndex((s) => s.place === "troas");
  assert.deepEqual(
    game.stops.map((s) => s.place),
    ["troas", "samothrace", "neapolis", "philippi"],
  );
  game.stops.forEach((stop, i) => {
    const row = journey.stops[i + offset];
    assert.equal(stop.place, row.place);
    const p = byId(places, row.place);
    const s = byId(stories, row.story);
    for (const field of ["name", "lon", "lat"])
      assert.equal(stop[field], p[field]);
    for (const field of ["title", "ref", "summary"])
      assert.equal(stop[field], s[field]);
  });
});
