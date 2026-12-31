import assert from "node:assert/strict";
import test from "node:test";
import atlas from "../data/atlas.json" with { type: "json" };
import { createGesture } from "../src/atlas/map/gestures.ts";
import { labelSpace } from "../src/atlas/map/labels.ts";
import {
  constrain,
  fit,
  projection,
  reconcile,
  transform,
  zoomAnchor,
} from "../src/atlas/map/projection.ts";
import { legs, routePath } from "../src/atlas/map/route.ts";

const phone = { w: 375, h: 388 };
const desktop = { w: 1058, h: 721 };
const view = { lon: 38, lat: 32, scale: 70 };
const site = (id) => atlas.places.find((p) => p.id === id);
const journey = (id) => atlas.journeys.find((j) => j.id === id).stops.map((s) => site(s.place));
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, `${a} ≠ ${b}`);

function covers(camera, size) {
  const { left, top, width, height } = projection(camera, size).image;
  assert.ok(left < 0 && left + width > size.w);
  assert.ok(top < 0 && top + height > size.h);
}

test("取景和缩放始终覆盖可见窗口，不拿左侧阅读栏或下方卡片作为地图边界", () => {
  for (const size of [phone, desktop, { w: 320.5, h: 765.25 }, { w: 2385, h: 320 }]) {
    for (const lon of [-100, 100]) {
      for (const lat of [-100, 100]) {
        const min = constrain({ lon, lat, scale: 0 }, size);
        near(min.scale, Math.max((size.w + 2) / 65, (size.h + 2) / (43 * 1.19)));
        covers(min, size);
        covers(constrain({ lon, lat, scale: 1000 }, size), size);
      }
    }
    covers(fit([], size, false), size);
    covers(fit([site("ur")], size, false), size);
  }
});

test("离中心缩放保留锚点，达到上限时使用实际比例，屏幕外的选中点不牵动控件", () => {
  const map = projection(view, desktop);
  const place = site("shechem");
  const point = zoomAnchor(map, desktop, place);
  assert.deepEqual(point, map.xy(place.lon, place.lat));
  for (const factor of [1.6, 0.7, 100]) {
    const next = transform(view, desktop, { from: point, to: point, factor });
    const after = projection(next, desktop).xy(place.lon, place.lat);
    near(after.x, point.x);
    near(after.y, point.y);
    assert.ok(next.scale <= 620);
  }
  assert.deepEqual(zoomAnchor(map, desktop, site("rome")), { x: desktop.w / 2, y: desktop.h / 2 });
});

test("双指同时缩放平移，松开任一指后另一指从当前位置接着拖，轻触仍可选站", () => {
  for (const released of [1, 2]) {
    const gesture = createGesture();
    gesture.start(1, { x: 50, y: 110 });
    assert.equal(gesture.move(1, { x: 51, y: 111 }), undefined);
    gesture.start(2, { x: 150, y: 110 });
    const midpoint = {
      lon: view.lon + (100 - phone.w / 2) / view.scale,
      lat: view.lat - (110 - phone.h / 2) / (view.scale * 1.19),
    };
    const first = transform(view, phone, gesture.move(1, { x: 25, y: 150 }));
    const pinch = transform(first, phone, gesture.move(2, { x: 225, y: 150 }));
    near(pinch.scale, view.scale * 2);
    const project = (camera) => projection(camera, phone).xy(midpoint.lon, midpoint.lat);
    near(project(pinch).x, 125);
    near(project(pinch).y, 150);
    gesture.end(released);
    gesture.end(released); // pointerup followed by lostpointercapture
    const remaining = 3 - released;
    const pan = transform(
      pinch,
      phone,
      gesture.move(remaining, { x: remaining === 1 ? 45 : 245, y: 135 }),
    );
    near(project(pan).x, 145);
    near(project(pan).y, 135);
    assert.equal(gesture.dragging, true);
    gesture.end(remaining);
    gesture.start(3, { x: 50, y: 80 });
    assert.equal(gesture.dragging, false);
  }
});

test("跨时期保留相机，明确重置、章节切回全章和切换到异地故事会重新取景", () => {
  const before = { ...desktop, period: "divided", focus: "bethel", reset: 4, locked: true };
  const target = { ...before, period: "patriarchs", focus: "abraham" };
  const frame = fit(journey("abraham"), desktop, false);
  assert.deepEqual(reconcile(view, before, target, frame), view);
  assert.deepEqual(reconcile(view, before, { ...target, reset: 5 }, frame), frame);
  assert.deepEqual(reconcile(view, before, { ...target, ...phone }, frame), view);
  assert.deepEqual(reconcile(view, before, { ...before, focus: "bethel,samaria" }, frame), frame);
  assert.deepEqual(
    reconcile(view, before, { ...target, focus: "ur", follow: 0 }, frame, site("ur")),
    frame,
  );
  const united = { ...before, period: "united", focus: "", locked: false };
  assert.deepEqual(reconcile(view, united, { ...united, period: "divided" }, frame), view);
});

test("播放时只跟随越界的新站次，手动拖离后不会在同一站反复回弹", () => {
  const target = {
    ...phone,
    reset: 2,
    period: "patriarchs",
    focus: "abraham",
    follow: 0,
    locked: false,
  };
  const point = site("egypt");
  const frame = fit(journey("abraham"), phone, false);
  assert.deepEqual(reconcile(view, target, target, frame, point), view);
  const next = reconcile(view, target, { ...target, follow: 5 }, frame, point);
  near(next.lon, point.lon);
  near(next.lat, point.lat);
  near(next.scale, view.scale);
});

test("行程控制点参与取景但不新增站次；窄屏和桌面上每一段路线的起终点保持对齐", () => {
  for (const j of atlas.journeys) {
    const stops = journey(j.id);
    const route = legs(stops);
    assert.equal(route.length, stops.length - 1);
    for (const size of [phone, desktop]) {
      const camera = fit(route.flat(), size, false);
      covers(camera, size);
      const { xy } = projection(camera, size);
      for (const [i, part] of route.entries()) {
        assert.equal(part[0], stops[i]);
        assert.equal(part.at(-1), stops[i + 1]);
        const { d } = routePath(part, xy);
        assert.doesNotMatch(d, /NaN|Infinity/);
        for (const { lon, lat } of part) {
          const { x, y } = xy(lon, lat);
          assert.ok(x >= 20 && x <= size.w - 20 && y >= 20 && y <= size.h - 20, j.id);
        }
      }
    }
  }
});

function projectedStops(stops, size) {
  const { xy } = projection(fit(legs(stops).flat(), size, false), size);
  return stops.map((p) => ({ ...xy(p.lon, p.lat), id: p.id, name: p.name, extra: "" }));
}

test("重访不被地点去重：去程和回程各有按钮位置，地名跟随选中的站次", () => {
  for (const id of ["naomi", "paul-1", "paul-2"]) {
    const stops = projectedStops(journey(id), phone);
    const current = stops.length - 1;
    const pins = labelSpace(phone, []).markers(stops, current, true);
    assert.equal(pins.length, stops.length);
    const sameSite = pins.filter((p) => p.origin.id === stops[current].id);
    assert.equal(sameSite.length, 2);
    assert.notDeepEqual(sameSite[0].dot, sameSite[1].dot);
    assert.deepEqual(
      sameSite.filter((p) => p.label).map((p) => p.i),
      [current],
    );
  }
});

test("375 像素默认取景优先显示六站地名，不与控件、其他图层或边缘相叠", () => {
  const tools = [
    { x: 135, y: 29, w: 262, h: 50 },
    { x: 337, y: 42, w: 70, h: 79 },
    { x: 346, y: 294, w: 50, h: 172 },
    { x: 61, y: 363, w: 104, h: 35 },
  ];
  const space = labelSpace(phone, tools);
  const stops = projectedStops(journey("abraham"), phone);
  const pins = space.markers(stops, 0, true);
  assert.equal(pins.length, 6);
  for (const { visible, dot, label } of pins) {
    assert.ok(visible && label);
    const center = { x: dot.x + label.x, y: dot.y + label.y };
    assert.equal(space.town(center, "城"), false);
    assert.equal(space.caption({ ...center, kind: "land", angle: 15, text: "山地" }), false);
  }
  assert.equal(space.town(tools[0], "城"), false);
  assert.equal(space.town({ x: 370, y: 65 }, "城"), false);
  assert.ok(
    labelSpace(phone, tools)
      .markers(stops, 0, false)
      .every((p) => !p.label),
  );
});
