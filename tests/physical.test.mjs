import assert from "node:assert/strict";
import test from "node:test";
import atlas from "../data/atlas.json" with { type: "json" };
import features from "../data/maps/physical.json" with { type: "json" };
import { addPoint, distanceKm, distanceText } from "../src/atlas/map/distance.ts";
import { labelSpace } from "../src/atlas/map/labels.ts";
import { activeFeatures, physicalCaption, projectFeature } from "../src/atlas/map/physical.ts";
import { fit, projection, transform } from "../src/atlas/map/projection.ts";
import { legs } from "../src/atlas/map/route.ts";

const place = (id) => atlas.places.find((p) => p.id === id);
const feature = (id) => features.find((f) => f.id === id);
const phone = { w: 375, h: 388 };

test("测距按球面直线估算，支持相同参考点和不足一公里的近点", () => {
  const ur = place("ur"),
    haran = place("haran");
  assert.equal(distanceText(ur, haran), "约 925 公里");
  assert.equal(distanceText(ur, ur), "0 公里");
  assert.equal(distanceText(ur, { ...ur, lat: ur.lat + 0.001 }), "不足 1 公里");
  assert.equal(distanceKm(ur, haran), distanceKm(haran, ur));
  const meridian = distanceKm({ lon: 30, lat: 30 }, { lon: 30, lat: 31 });
  assert.ok(Math.abs(meridian - 111.195) < 0.001);
});

test("从屏幕反投影选点，拖动、缩放后的同一地标仍返回原坐标", () => {
  for (const size of [
    { w: 375, h: 388.2 },
    { w: 1058, h: 721 },
  ]) {
    const before = { lon: 37.5, lat: 33, scale: 18 };
    const after = transform(before, size, {
      from: { x: 45, y: 130 },
      to: { x: 125, y: 152 },
      factor: 1.8,
    });
    for (const view of [before, after]) {
      const map = projection(view, size);
      for (const site of [place("ur"), place("haran"), place("shechem")]) {
        const point = map.position(map.xy(site.lon, site.lat));
        assert.ok(distanceKm(point, site) < 1e-8);
      }
    }
  }
});

test("测距只保留两点，第三次选择开始新一组而非累计沿途里程", () => {
  const a = place("ur"),
    b = place("haran"),
    c = place("bethel");
  const pair = addPoint(addPoint([], a), b);
  assert.deepEqual(pair, [a, b]);
  assert.deepEqual(addPoint(pair, c), [c]);
  assert.deepEqual(addPoint([a], a), [a, a]);
});

test("自然地理数据都有出处、限制及底图范围内的经纬度", () => {
  assert.equal(new Set(features.map((f) => f.id)).size, 8);
  for (const { id, name, label, angle, source, note, lines } of features) {
    assert.ok(id && name && note && Number.isFinite(angle));
    assert.match(source, /^Natural Earth 1:10m v5\.0\.0 · .+ · .+ · \d+(, \d+)*$/);
    for (const point of [label, ...lines.flat()]) {
      const [lon, lat] = point;
      assert.equal(point.length, 2);
      assert.ok(Number.isFinite(lon) && lon >= 0 && lon <= 65, id);
      assert.ok(Number.isFinite(lat) && lat >= 10 && lat <= 53, id);
    }
  }
});

test("保留四河的原始部件和顶点顺序，约旦河不穿湖、不延伸到死海南盆", () => {
  const expected = {
    jordan: [22, 111],
    euphrates: [432, 88, 123, 79, 24, 17, 37, 257],
    tigris: [200, 164, 572],
    nile: [6, 403, 331],
  };
  for (const [id, lengths] of Object.entries(expected)) {
    const river = feature(id);
    assert.equal(river.kind, "river");
    assert.deepEqual(
      river.lines.map((line) => line.length),
      lengths,
    );
  }
  const jordan = feature("jordan");
  assert.match(jordan.source, / · Jordan · 1159114369$/);
  const [upper, lower] = jordan.lines;
  assert.deepEqual(upper[0], [35.8639, 33.5964]);
  assert.deepEqual(upper.at(-1), [35.5989, 32.8997]);
  assert.deepEqual(lower[0], [35.5769, 32.7203]);
  assert.deepEqual(lower.at(-1), [35.559, 31.7655]);
  assert.ok(lower.every(([, lat]) => lat >= 31.7655));

  const map = projection({ lon: 35.59, lat: 32.81, scale: 620 }, phone);
  const projected = projectFeature(jordan, map, phone);
  assert.deepEqual(
    projected.lines,
    jordan.lines.map((line) => line.map(([lon, lat]) => map.xy(lon, lat))),
  );
  const latitudes = projected.samples.map((p) => map.position(p).lat);
  assert.ok(latitudes.some((lat) => lat > 32.8997) && latitudes.some((lat) => lat < 32.7203));
  assert.ok(latitudes.every((lat) => lat >= 32.8997 || lat <= 32.7203));
});

function contains(ring, [x, y]) {
  let inside = false;
  for (let i = 1; i < ring.length; i++) {
    const [ax, ay] = ring[i - 1],
      [bx, by] = ring[i];
    if (ay > y !== by > y && x < ax + ((y - ay) * (bx - ax)) / (by - ay)) inside = !inside;
  }
  return inside;
}

test("地貌采用单个闭合面，四处核准的标注锚点在相应面内", () => {
  for (const [id, label, count] of [
    ["lebanon-range", [35.85, 33.95], 23],
    ["syrian-desert", [39, 32.75], 61],
    ["negev-desert", [34.8, 30.9], 31],
    ["nile-delta", [31.13, 30.84], 53],
  ]) {
    const f = feature(id);
    assert.equal(f.lines.length, 1);
    const [ring] = f.lines;
    assert.equal(ring.length, count);
    assert.deepEqual(ring[0], ring.at(-1));
    assert.deepEqual(f.label, label);
    assert.ok(contains(ring, label), id);
  }
});

test("三项开关的八种组合互不干扰，三角洲只随河流显示", () => {
  const rivers = ["euphrates", "jordan", "nile", "tigris", "nile-delta"];
  for (const 河流 of [false, true]) {
    for (const 山脉 of [false, true]) {
      for (const 旷野 of [false, true]) {
        const actual = activeFeatures({ 河流, 山脉, 旷野 }).map((f) => f.id);
        const expected = [
          ...(河流 ? rivers : []),
          ...(山脉 ? ["lebanon-range"] : []),
          ...(旷野 ? ["negev-desert", "syrian-desert"] : []),
        ];
        assert.deepEqual(actual.sort(), expected.sort());
      }
    }
  }
});

test("窄屏优先保留六站及控件，三层均可标注，拥挤时宁可不画字", () => {
  const stops = atlas.journeys.find((j) => j.id === "abraham").stops.map((s) => place(s.place));
  const map = projection(fit(legs(stops).flat(), phone, false), phone);
  const space = labelSpace(phone, [
    { x: 137, y: 29, w: 266, h: 50 },
    { x: 337, y: 42, w: 70, h: 79 },
    { x: 346, y: 273, w: 50, h: 215 },
    { x: 60, y: 363, w: 102, h: 35 },
  ]);
  const pins = space.markers(
    stops.map((p) => ({ ...p, ...map.xy(p.lon, p.lat), extra: "" })),
    0,
    true,
  );
  assert.ok(pins.every((p) => p.visible && p.label));
  const blocked = labelSpace(phone, [{ ...phone, x: phone.w / 2, y: phone.h / 2 }]);
  const kinds = new Set();
  for (const f of activeFeatures({ 河流: true, 山脉: true, 旷野: true })) {
    const projected = projectFeature(f, map, phone);
    assert.equal(physicalCaption(projected, blocked), undefined);
    const name = physicalCaption(projected, space);
    if (!name) continue;
    kinds.add(name.kind);
    assert.equal(space.caption(name), false);
    assert.equal(space.town(name, "城"), false);
  }
  for (const kind of ["river", "range", "desert"]) assert.ok(kinds.has(kind), kind);
});

test("放大后河名可在同一河道的可见段补标，离开水系后不留孤立文字", () => {
  const map = projection({ lon: 35.73, lat: 33.3, scale: 620 }, phone);
  const upper = projectFeature(feature("jordan"), map, phone);
  assert.ok(upper.anchor.y > phone.h);
  const name = physicalCaption(upper, labelSpace(phone, []));
  assert.equal(name.text, "约旦河");
  assert.ok(upper.samples.some((p) => Math.hypot(p.x - name.x, p.y - name.y) < 19));
  const dry = projection({ lon: 39, lat: 32.75, scale: 620 }, phone);
  assert.equal(
    physicalCaption(projectFeature(feature("jordan"), dry, phone), labelSpace(phone, [])),
    undefined,
  );
});
